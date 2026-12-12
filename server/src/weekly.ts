/**
 * The words of the weekly email. The app's preview asks for the same thing, so what the screen shows is what gets sent.
 * Every figure comes from the review; nothing here is written by a model.
 */
import { Rules, knownRuleDays } from "./engine/rules.ts";
import type { BreakView, Review } from "./review.ts";

/** The same short rule names the app uses. */
const NAME: Record<keyof Rules, string> = {
  maxSingleTokenPct: "Biggest single token",
  minUsdcPct: "Stablecoin floor",
  minTokenAgeDays: "Minimum token age",
  maxTop10Pct: "Top-10 holders",
  maxExitCostPct: "Exit cost",
  maxSwapsPerWeek: "Swaps a week",
  maxTradeUsd: "Biggest single trade",
  maxBuyAfterRisePct: "No buying a pump",
  maxTokenCount: "Tokens held",
  maxLongTailPct: "Long-tail total",
  minSolReserve: "SOL for fees",
  minLiquidityUsd: "Token liquidity",
  maxAuthorityPct: "Creator control",
};
const HABIT = new Set<keyof Rules>(["maxSwapsPerWeek", "maxTradeUsd", "maxBuyAfterRisePct"]);
const MAX_STARTED = 4;

export interface WeeklySummary {
  /** what the holdings did; the email leads with it */
  headline: string;
  direction: "up" | "down" | "flat";
  /** what the wallet is worth, and money that came or went */
  worth: string;
  /** the tokens that moved the week most */
  moved: string[];
  /** rule-days kept, and how many rules are broken now */
  rules: string;
  /** breaks that began this week and why, newest first */
  started: string[];
  /** how many more began than are listed */
  more: number;
}

const HOW = { bought: "bought this week", sold: "sold", traded: "bought and sold", price: "price moved" } as const;
const MAX_MOVED = 3;

function why(b: BreakView): string {
  switch (b.cause) {
    case "price": return b.alsoTraded ? "the price did this, though you also traded it that day" : "the price did this";
    case "trade": return HABIT.has(b.rule) ? "your trading did this" : "your trade did this";
    case "transfer": return "a transfer did this";
    case "mixed": return "your trades and a transfer together did this";
    case "rule": return "you tightened the limit";
    default: return "";
  }
}

const usd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const signed = (n: number) => (n > 0 ? "+" : "-") + usd(Math.abs(n));

export function weeklySummary(r: Review): WeeklySummary {
  const of = knownRuleDays(r.rings);
  const week = r.weeks[r.weeks.length - 1];
  const x = week?.result;
  const p = x?.performanceUsd ?? 0;
  const direction = Math.abs(p) < 0.005 ? "flat" : p > 0 ? "up" : "down";
  const flows = [
    x && x.inflowsUsd >= 0.005 ? `added ${usd(x.inflowsUsd)}` : "",
    x && x.outflowsUsd >= 0.005 ? `took out ${usd(x.outflowsUsd)}` : "",
  ].filter(Boolean).join(" and ");
  const fresh = r.breaks.filter((b) => b.cause != null && b.cause !== "before" && b.ts >= (week?.startTs ?? 0));
  // count rules, not token-by-token checks, so five tokens breaking one rule reads as one thing, as it does on Home
  const over = new Set(r.today.filter((c) => c.status === "breach").map((c) => c.rule)).size;
  const kept = of > 0 ? `You kept ${r.rings.kept} of ${of} rule-days.` : "Not enough checked days yet to count rule-days.";
  return {
    headline: direction === "flat" ? "Your holdings did not move this week." : `Your holdings ${p > 0 ? "gained" : "lost"} ${usd(Math.abs(p))} this week.`,
    direction,
    worth: `Your wallet is worth ${usd(r.now.totalUsd)}.${flows ? ` You ${flows}, which is not counted as gain or loss.` : ""}`,
    // token names come from whoever made the token, so they are cut short
    moved: (week?.movers.rows ?? []).slice(0, MAX_MOVED).map((m) => `${(m.symbol ?? "An unknown token").slice(0, 16)}: ${signed(m.usd)}, ${HOW[m.how]}.`),
    rules: `${kept} ${over > 0 ? `${over} of your rules ${over === 1 ? "is" : "are"} broken today.` : "Everything is within your limits today."}`,
    started: fresh.slice(0, MAX_STARTED).map((b) => `${NAME[b.rule]}${b.symbol ? `, ${b.symbol}` : ""} (${day(b.ts)}): ${why(b)}.`),
    more: Math.max(0, fresh.length - MAX_STARTED),
  };
}
