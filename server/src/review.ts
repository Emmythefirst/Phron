import { computeWeek, WeekResult } from "./engine/week.ts";
import { splitWeekPnl } from "./engine/pnl.ts";
import { PRESETS, Rules, RuleCheck, TokenFacts, evaluateDay, summariseRings } from "./engine/rules.ts";
import {
  Observation, RuleHistory, TimelineEvent, LimitSuggestion,
  observations, ruleHistories, ruleTransitionEvents, suggestSingleTokenLimits,
} from "./engine/insights.ts";
import { Flow, Holding, Snapshot, Swap, kindOf } from "./engine/types.ts";
import { evaluateHabits } from "./engine/rules.ts";
import { collapseSwaps, fetchBalances, fetchTrades, fetchTransfers, Transfer } from "./data/wallet.ts";
import { DailyCloses, STALE_AFTER_DAYS, dailyCloses, dayStart, lastClose, priceAtMidnight, priceAtTs, solHistory, solSparkline, sparkline, staleDays, priceHistory, PricePoint, changeSinceClose, solChangeSinceClose } from "./data/prices.ts";
import { tokenImages } from "./data/tokenMeta.ts";
import { ExitQuote, exitQuote } from "./data/jupiter.ts";
import { TokenIndicators, tokenIndicators } from "./data/tokenFacts.ts";
import { stats } from "./data/client.ts";
import { ATTRIBUTION } from "./attribution.ts";

const DAY = 86400;
const MIN_FLOW_EVENT_USD = 5;

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

export const isoDay = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);

export interface HoldingView {
  token: string;
  symbol: string | null;
  kind: "sol" | "stable" | "other";
  balance: number;
  /** exact integer balance (needed for swap quotes) */
  balanceRaw: string | null;
  priceUsd: number | null;
  paperUsd: number | null;
  sharePct: number | null;
  /** days since the token last traded (per daily candles); a high value means the price is a stale mark */
  priceStaleDays: number | null;
  exits: ExitQuote[]; // quarter, half, all (long-tail tokens only)
  indicators: TokenIndicators | null;
  facts: TokenFacts;
  /** CoinGecko logo URL (allow-listed hosts only), null when none */
  imageUrl: string | null;
  /** last 14 daily closes for a trend line, null when stale or flat */
  spark: number[] | null;
  /** daily closes for the last ~60 days (oldest first), null when the price is stale or flat */
  prices: PricePoint[] | null;
  /** percent moved since yesterday's close (00:00 UTC); null for stablecoins and for tokens that did not trade yesterday */
  changePct: number | null;
}

export interface WeekView {
  startTs: number;
  endTs: number;
  result: WeekResult;
  /** locked in = realised from sells this week; on paper = change on what you still hold (week-scoped, before swap costs) */
  pnl: { lockedInUsd: number; onPaperUsd: number; totalBeforeCostsUsd: number };
  swaps: number;
  flows: number;
}

export interface Review {
  address: string;
  generatedAt: string;
  rulesPreset: string;
  rules: Rules;
  now: { totalUsd: number; holdings: HoldingView[]; unpriced: { token: string; symbol: string | null; balance: number; imageUrl: string | null }[] };
  rings: ReturnType<typeof summariseRings>;
  today: RuleCheck[];
  observations: Observation[];
  weeks: WeekView[];
  /** one entry per rule that is on; days oldest-first, last = today; dayTs are the matching UTC midnights (last = now) */
  ruleHistories: RuleHistory[];
  dayTs: number[];
  /** paper value (priced holdings) at each entry of dayTs; the last is live. Exit value is only known for today, so there is no history of it. */
  dayValues: number[];
  /** per rule, the day's worst value (highest for "at most" rules, lowest for "at least" rules), null when unknown; aligned with dayTs */
  ruleSeries: Record<string, (number | null)[]>;
  suggestions: LimitSuggestion;
  events: TimelineEvent[];
  dataNotes: string[];
  /** required credit lines: show `attribution.data` next to CoinGecko data and `attribution.quotes` next to exit values */
  attribution: typeof ATTRIBUTION;
  apiCalls: number;
}

export interface ReviewOptions {
  weeks?: number;
  presetName?: string;
  rules?: Rules;
  /** previously saved daily rule checks keyed by UTC date (YYYY-MM-DD); they replace reconstructed ones */
  persisted?: Map<string, RuleCheck[]>;
}

export async function buildReview(address: string, opts: ReviewOptions = {}): Promise<Review> {
  const nWeeks = opts.weeks ?? 8;
  const rules = opts.rules ?? PRESETS.balanced;
  const presetName = opts.presetName ?? "balanced";
  const callsBefore = stats.calls;
  const now = Math.floor(Date.now() / 1000);
  const lastMid = dayStart(now);
  const nDays = nWeeks * 7;
  const earliest = lastMid - nDays * DAY;
  const notes: string[] = [];

  const [bal, tr, td] = await Promise.all([
    fetchBalances(address),
    fetchTransfers(address, earliest, now),
    fetchTrades(address, earliest, now),
  ]);
  const swaps: Swap[] = collapseSwaps(td.legs);
  const swapTxs = new Set(swaps.map((s) => s.tx));
  if (tr.truncated || td.truncated) notes.push("Very active wallet: some history was capped, so older weeks may be incomplete.");

  // Token universe for historical prices: current holdings first, then tokens seen in activity.
  const activity = new Map<string, number>();
  for (const t of tr.transfers) activity.set(t.token, (activity.get(t.token) ?? 0) + 1);
  const universe = [
    ...new Set([...bal.holdings.filter((h) => h.balance > 0).map((h) => h.token), ...[...activity].sort((a, b) => b[1] - a[1]).map(([t]) => t)]),
  ].slice(0, 40);
  const closes = new Map<string, DailyCloses>();
  await mapLimit(universe, 6, async (t) => void closes.set(t, await dailyCloses(t)));
  if (universe.length >= 40) notes.push("Only the 40 most relevant tokens were priced historically.");

  // A token that has not traded for over a week has no live market price: the figure CoinGecko shows is a stale mark
  // that differs from its last real candle, which made today's value jump away from history. Value such tokens at their
  // last traded price everywhere, so today and every past day agree.
  let restated = 0;
  for (const h of bal.holdings) {
    if (h.balance <= 0 || kindOf(h.token) !== "other") continue;
    const c = closes.get(h.token);
    if (!c) continue;
    const stale = staleDays(c, now);
    const last = lastClose(c, now);
    if (stale != null && stale > STALE_AFTER_DAYS && last != null) { h.priceUsd = last; restated++; }
  }
  if (restated > 0) notes.push(`${restated} ${restated === 1 ? "token has" : "tokens have"} not traded for over a week, so ${restated === 1 ? "it is" : "they are"} valued at the last price ${restated === 1 ? "it" : "they"} traded at, not a live price.`);

  const currentBal = new Map(bal.holdings.map((h) => [h.token, h]));
  const symbols = new Map<string, string | null>(bal.holdings.map((h) => [h.token, h.symbol ?? null]));
  for (const t of tr.transfers) if (!symbols.has(t.token)) symbols.set(t.token, t.symbol ?? null);

  const signed = (t: Transfer) => (t.direction === "in" ? t.amount : -t.amount);

  /** Balances at a UTC midnight, replayed backward from current balances. */
  const snapshotAt = (mid: number): Snapshot => {
    const bals = new Map<string, number>();
    for (const [t, h] of currentBal) bals.set(t, h.balance);
    for (const t of tr.transfers) if (t.ts > mid) bals.set(t.token, (bals.get(t.token) ?? 0) - signed(t));
    const holdings: Holding[] = [];
    for (const [token, b] of bals) {
      if (b <= 1e-9) continue;
      const c = closes.get(token);
      holdings.push({ token, symbol: symbols.get(token) ?? null, balance: b, priceUsd: c ? priceAtMidnight(c, mid) : null });
    }
    return { ts: mid, holdings };
  };
  const snapCache = new Map<number, Snapshot>();
  const snap = (mid: number) => snapCache.get(mid) ?? (snapCache.set(mid, snapshotAt(mid)), snapCache.get(mid)!);

  // Weekly attribution, oldest first.
  const weeks: WeekView[] = [];
  for (let k = nWeeks; k >= 1; k--) {
    const t0 = lastMid - k * 7 * DAY;
    const t1 = t0 + 7 * DAY;
    const flows: Flow[] = tr.transfers
      .filter((t) => t.ts > t0 && t.ts <= t1 && !swapTxs.has(t.tx))
      .map((t) => {
        const c = closes.get(t.token);
        const p = c ? priceAtTs(c, t.ts) : null;
        return { ts: t.ts, tx: t.tx, token: t.token, amount: t.amount, usd: p == null ? null : p * t.amount, direction: t.direction };
      });
    const wSwaps = swaps.filter((s) => s.ts > t0 && s.ts <= t1);
    const input = { start: snap(t0), end: snap(t1), flows, swaps: wSwaps };
    const p = splitWeekPnl(input);
    weeks.push({
      startTs: t0, endTs: t1, result: computeWeek(input),
      pnl: { lockedInUsd: p.lockedInUsd, onPaperUsd: p.onPaperUsd, totalBeforeCostsUsd: p.totalBeforeCostsUsd },
      swaps: wSwaps.length, flows: flows.length,
    });
  }

  // Current holdings view, with exit quotes and indicators for the largest long-tail tokens.
  const priced = bal.holdings.filter((h) => h.balance > 0 && h.priceUsd != null);
  const total = priced.reduce((s, h) => s + h.balance * h.priceUsd!, 0);
  const longTail = priced
    .filter((h) => kindOf(h.token) === "other" && h.balance * h.priceUsd! >= 1)
    .sort((a, b) => b.balance * b.priceUsd! - a.balance * a.priceUsd!)
    .slice(0, 6);
  const detail = new Map<string, { exits: ExitQuote[]; ind: TokenIndicators }>();
  await mapLimit(longTail, 3, async (h) => {
    const paper = h.balance * h.priceUsd!;
    const [ind, ...exits] = await Promise.all([
      tokenIndicators(h.token),
      ...[0.25, 0.5, 1].map((f) => exitQuote(h.token, h.balanceRaw!, paper, f)),
    ]);
    detail.set(h.token, { exits, ind });
  });

  const images = await tokenImages(bal.holdings.filter((h) => h.balance > 0).map((h) => h.token).slice(0, 60));
  const solSpark = bal.holdings.some((h) => h.balance > 0 && kindOf(h.token) === "sol") ? await solSparkline() : null;
  const solHist = bal.holdings.some((h) => h.balance > 0 && kindOf(h.token) === "sol") ? await solHistory() : null;
  const factsNow: Record<string, TokenFacts> = {};
  const views: HoldingView[] = bal.holdings
    .filter((h) => h.balance > 0)
    .map((h) => {
      const paper = h.priceUsd != null ? h.balance * h.priceUsd : null;
      const d = detail.get(h.token);
      const all = d?.exits[2];
      const facts: TokenFacts = d
        ? {
            ageDays: d.ind.firstPoolCreatedAt != null ? (now - d.ind.firstPoolCreatedAt) / DAY : null,
            top10Pct: d.ind.top10Pct,
            // no route = cannot be sold: counted as a 100% exit cost for the rule, shown as "no route" in the UI
            exitCostPct: all?.status === "ok" ? all.costPct : all?.status === "no_route" ? 100 : null,
            liquidityUsd: d.ind.liquidityUsd,
            // true if the creator can still mint or freeze; false only when both are known to be closed
            authoritySet: d.ind.mintAuthoritySet === true || d.ind.freezeAuthoritySet === true ? true : d.ind.mintAuthoritySet === false && d.ind.freezeAuthoritySet === false ? false : null,
          }
        : {};
      if (d) factsNow[h.token] = facts;
      const c = closes.get(h.token);
      return {
        token: h.token, symbol: h.symbol ?? null, kind: kindOf(h.token), balance: h.balance, balanceRaw: h.balanceRaw ?? null, priceUsd: h.priceUsd, paperUsd: paper,
        sharePct: paper != null && total > 0 ? (paper / total) * 100 : null,
        priceStaleDays: kindOf(h.token) === "other" && c ? staleDays(c, now) : null,
        exits: d?.exits ?? [], indicators: d?.ind ?? null, facts,
        imageUrl: images.get(h.token) ?? null,
        prices: kindOf(h.token) === "sol" ? solHist : kindOf(h.token) === "stable" || !c ? null : priceHistory(c, now),
        spark: kindOf(h.token) === "sol" ? solSpark : kindOf(h.token) === "stable" || !c ? null : sparkline(c, now),
        changePct: kindOf(h.token) === "sol" ? solChangeSinceClose(solHist, now, h.priceUsd) : kindOf(h.token) === "stable" || !c ? null : changeSinceClose(c, now, h.priceUsd),
      };
    })
    .sort((a, b) => (b.paperUsd ?? -1) - (a.paperUsd ?? -1));

  // Daily rule checks for every day in the window (oldest first), then today (live).
  // Reconstructed days know balances, prices and token age; holder concentration and exit cost are
  // only known for days saved by the daily job (persisted), otherwise they show as unknown.
  const dayTs: number[] = [];
  const daily: RuleCheck[][] = [];
  const maxShare: number[] = [];
  const dayValues: number[] = [];
  const totalOf = (s: Snapshot) => s.holdings.reduce((a, h) => (h.priceUsd != null && h.balance > 0 ? a + h.balance * h.priceUsd : a), 0);
  const maxLongTailShare = (s: Snapshot) => {
    const p = s.holdings.filter((h) => h.priceUsd != null && h.balance > 0);
    const t = p.reduce((a, h) => a + h.balance * h.priceUsd!, 0);
    return t > 0 ? Math.max(0, ...p.filter((h) => kindOf(h.token) === "other").map((h) => ((h.balance * h.priceUsd!) / t) * 100)) : 0;
  };
  for (let i = nDays - 1; i >= 0; i--) {
    const mid = lastMid - i * DAY;
    const s = snap(mid);
    const f: Record<string, TokenFacts> = {};
    for (const [t, now_] of Object.entries(factsNow)) f[t] = { ageDays: now_.ageDays != null ? now_.ageDays - (now - mid) / DAY : null };
    const saved = opts.persisted?.get(isoDay(mid));
    daily.push(saved ?? evaluateDay(s, rules, f));
    dayTs.push(mid);
    maxShare.push(maxLongTailShare(s));
    dayValues.push(totalOf(s));
  }
  const liveSnap: Snapshot = { ts: now, holdings: bal.holdings.map((h) => ({ ...h })) };
  const today = evaluateDay(liveSnap, rules, factsNow);
  daily.push(today);
  dayTs.push(now);
  maxShare.push(maxLongTailShare(liveSnap));
  dayValues.push(totalOf(liveSnap));


  // Habit rules come from the swap history, not from balances, so they are added to every day, saved or rebuilt.
  if (rules.maxSwapsPerWeek != null || rules.maxTradeUsd != null || rules.maxBuyAfterRisePct != null) {
    // how much a long-tail token had risen over the full day before a swap bought it (daily candles, so "the day before")
    const riseOf = (s: Swap): number | null => {
      if (kindOf(s.tokenOut) !== "other") return null;
      const c = closes.get(s.tokenOut);
      if (!c) return null;
      const day = dayStart(s.ts);
      const p1 = priceAtMidnight(c, day);
      const p0 = priceAtMidnight(c, day - DAY);
      return p1 != null && p0 != null && p0 > 0 ? (p1 / p0 - 1) * 100 : null;
    };
    daily.forEach((d, i) => d.push(...evaluateHabits(swaps, rules, dayTs[i], earliest, riseOf)));
  }

  // for "at least" rules the worst value of a day is the lowest one
  const MIN_RULES = new Set<string>(["minUsdcPct", "minTokenAgeDays", "minSolReserve", "minLiquidityUsd"]);
  const ruleSeries: Record<string, (number | null)[]> = {};
  for (const [k, limit] of Object.entries(rules)) {
    if (limit == null) continue;
    ruleSeries[k] = daily.map((d) => {
      const vs = d.filter((c) => c.rule === k && c.value != null).map((c) => c.value as number);
      return vs.length ? (MIN_RULES.has(k) ? Math.min(...vs) : Math.max(...vs)) : null;
    });
  }

  const histories = ruleHistories(daily, rules);
  const last7 = daily.slice(-7);

  const obs = observations({
    rules, today,
    holdings: views.map((v) => {
      const all = v.exits[2];
      return {
        token: v.token, symbol: v.symbol, kind: v.kind, paperUsd: v.paperUsd, sharePct: v.sharePct, priceStaleDays: v.priceStaleDays,
        exitStatus: all ? all.status : "none", exitCostPct: all?.status === "ok" ? all.costPct : null, top10Pct: v.indicators?.top10Pct ?? null,
      };
    }),
  });

  // Timeline: swaps, notable deposits/withdrawals, rule transitions. Each carries its evidence transactions.
  const events: TimelineEvent[] = [];
  for (const s of swaps) {
    if (s.ts < earliest) continue;
    events.push({
      ts: s.ts, type: "swap", token: s.tokenIn, symbol: symbols.get(s.tokenIn) ?? null, tokenOut: s.tokenOut, symbolOut: symbols.get(s.tokenOut) ?? null,
      values: { amountIn: s.amountIn, amountOut: s.amountOut, ...(s.inUsd != null ? { inUsd: s.inUsd } : {}), ...(s.outUsd != null ? { outUsd: s.outUsd } : {}) },
      evidenceTx: [s.tx],
    });
  }
  for (const t of tr.transfers) {
    if (swapTxs.has(t.tx)) continue;
    const c = closes.get(t.token);
    const p = c ? priceAtTs(c, t.ts) : null;
    if (p == null || p * t.amount < MIN_FLOW_EVENT_USD) continue;
    events.push({
      ts: t.ts, type: t.direction === "in" ? "deposit" : "withdrawal", token: t.token, symbol: symbols.get(t.token) ?? null,
      values: { amount: t.amount, usd: p * t.amount }, evidenceTx: [t.tx],
    });
  }
  events.push(...ruleTransitionEvents(histories, dayTs));
  events.sort((a, b) => b.ts - a.ts);

  notes.push(
    "Balances are current-only at the data source, so past weeks are reconstructed by replaying transfers backward (native SOL network fees are not replayed).",
    "Past prices are the daily close at UTC midnight (last known price when a token has stopped trading); stablecoins are valued at $1 in history. Transfers are valued at the day's close and are estimates.",
    "Weekly figures cover tokens that can be priced; tokens without a price are listed and excluded. Hold-versus-trade comparisons are hindsight and use end-of-week prices.",
    "Holder concentration and exit cost are only known for days since your first saved check; earlier days show those rules as unknown.",
  );

  return {
    address,
    generatedAt: new Date(now * 1000).toISOString(),
    rulesPreset: presetName,
    rules,
    now: {
      totalUsd: total,
      holdings: views,
      unpriced: bal.holdings.filter((h) => h.balance > 0 && h.priceUsd == null).map((h) => ({ token: h.token, symbol: h.symbol ?? null, balance: h.balance, imageUrl: images.get(h.token) ?? null })),
    },
    rings: summariseRings(last7),
    today,
    observations: obs,
    weeks,
    ruleHistories: histories,
    dayTs,
    dayValues,
    ruleSeries,
    suggestions: suggestSingleTokenLimits(maxShare, rules.maxSingleTokenPct),
    events,
    dataNotes: notes,
    attribution: ATTRIBUTION,
    apiCalls: stats.calls - callsBefore,
  };
}
