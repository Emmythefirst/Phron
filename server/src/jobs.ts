import { db } from "./db/db.ts";
import { buildReview, isoDay, Review } from "./review.ts";
import { getRules, getVersions } from "./store.ts";
import { loadPersistedChecks, saveDay, saveReport, trackedWallets } from "./persist.ts";
import { factsForLastWeek, narrate } from "./narration.ts";
import { alertEmail, queueAndSend, weeklyEmail } from "./email.ts";
import { weeklySummary } from "./weekly.ts";
import { PRESETS } from "./engine/rules.ts";

const APP_URL = () => process.env.APP_URL ?? "http://localhost:5173";

/** Rules the person set (or the default preset) plus their saved daily checks. */
export async function reviewForWallet(address: string): Promise<Review> {
  const stored = await getRules(address);
  const persisted = await loadPersistedChecks(address);
  const versions = await getVersions(address);
  return buildReview(address, { rules: stored.params ?? PRESETS.balanced, presetName: stored.preset, persisted, versions });
}

/** Rules that went from kept yesterday to broken today (one alert per wallet per day at most). */
export function newlyBroken(r: Review): string[] {
  return r.ruleHistories
    .filter((h) => h.days.length >= 2 && h.days[h.days.length - 2] === "ok" && h.days[h.days.length - 1] === "breach")
    .map((h) => h.rule);
}

const RULE_LABEL: Record<string, string> = {
  maxSingleTokenPct: "No single long-tail token above your share limit",
  minUsdcPct: "Keep at least your minimum in USDC",
  minTokenAgeDays: "Skip tokens younger than your age limit",
  maxTop10Pct: "Top-10 holder share within your limit",
  maxExitCostPct: "Selling a whole position within your exit-cost limit",
  maxSwapsPerWeek: "Swaps in a week within your cap",
  maxTradeUsd: "No single swap above your size cap",
  maxBuyAfterRisePct: "No buying a token right after it jumped",
  maxTokenCount: "Number of tokens within your cap",
  maxLongTailPct: "Long-tail share within your limit",
  minSolReserve: "Enough SOL kept for fees",
  minLiquidityUsd: "Token liquidity above your minimum",
  maxAuthorityPct: "Share in tokens the creator can still mint or freeze within your limit",
};

export async function runDaily(log = console.log) {
  const today = isoDay(Math.floor(Date.now() / 1000));
  const wallets = await trackedWallets();
  for (const w of wallets) {
    try {
      const r = await reviewForWallet(w.address);
      await saveDay(w.address, r);
      const broke = newlyBroken(r);
      if (broke.length && w.email && w.email_alerts) {
        const m = alertEmail(broke.map((b) => `${RULE_LABEL[b] ?? b}: crossed today.`), APP_URL(), w.address);
        const status = await queueAndSend({ wallet: w.address, kind: "alert", day: today, to: w.email, ...m });
        log(`alert ${w.address.slice(0, 6)}… ${status}`);
      }
      log(`daily ok ${w.address.slice(0, 6)}… calls=${r.apiCalls}`);
    } catch (e) {
      log(`daily FAILED ${w.address.slice(0, 6)}…`, e instanceof Error ? e.message : e);
    }
  }
  return wallets.length;
}

export async function runWeekly(log = console.log) {
  const today = isoDay(Math.floor(Date.now() / 1000));
  const wallets = await trackedWallets();
  for (const w of wallets) {
    try {
      const r = await reviewForWallet(w.address);
      const facts = factsForLastWeek(r);
      const n = await narrate(facts);
      // the facts carry dates as people read them; the table needs a real date
      await saveReport(w.address, isoDay(r.weeks[r.weeks.length - 1].startTs), facts, n.text, n.source);
      if (w.email && w.email_weekly) {
        const m = weeklyEmail(weeklySummary(r), APP_URL(), w.address);
        const status = await queueAndSend({ wallet: w.address, kind: "weekly", day: today, to: w.email, ...m });
        log(`weekly ${w.address.slice(0, 6)}… ${n.source} email=${status}`);
      } else log(`weekly ${w.address.slice(0, 6)}… ${n.source} (no email)`);
    } catch (e) {
      log(`weekly FAILED ${w.address.slice(0, 6)}…`, e instanceof Error ? e.message : e);
    }
  }
  return wallets.length;
}

/**
 * Tiny in-process scheduler (no extra service to run). Every 20 minutes: if today's daily job has not
 * run for a tracked wallet, run it; on Mondays (UTC) also build weekly reviews once. All steps are idempotent.
 */
export function startScheduler(log = console.log) {
  let lastDaily = "";
  let lastWeekly = "";
  const tick = async () => {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    try {
      if (lastDaily !== today) {
        lastDaily = today;
        await runDaily(log);
      }
      if (now.getUTCDay() === 1 && lastWeekly !== today) {
        lastWeekly = today;
        await runWeekly(log);
      }
    } catch (e) {
      log("scheduler tick failed", e instanceof Error ? e.message : e);
    }
  };
  setTimeout(tick, 5000);
  return setInterval(tick, 20 * 60 * 1000);
}
