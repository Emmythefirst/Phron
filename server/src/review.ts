import { computeWeek, rebuildSnapshot, WeekResult } from "./engine/week.ts";
import { Mover, splitWeekPnl, weekMovers } from "./engine/pnl.ts";
import { PRESETS, Rules, RuleCheck, TokenFacts, evaluateDay, summariseRings } from "./engine/rules.ts";
import {
  Observation, RuleHistory, TimelineEvent, LimitSuggestion,
  observations, ruleHistories, ruleTransitionEvents, suggestSingleTokenLimits, withWeekAgo,
} from "./engine/insights.ts";
import { Flow, Holding, Snapshot, Swap, kindOf, normMint } from "./engine/types.ts";
import { evaluateHabits } from "./engine/rules.ts";
import { Cause, Move, breakRuns, causeOfBreak } from "./engine/cause.ts";
import { MIN_RULES, RuleVersion, factsFromSaved, rulesOn } from "./engine/ruleDates.ts";
import { fetchBalances, fetchTrades, fetchTransfers, swapsFrom, Transfer } from "./data/wallet.ts";
import { DailyCloses, STALE_AFTER_DAYS, dailyCloses, dayStart, lastClose, momentKey, priceAtMidnight, priceAtMoment, priceAtTs, solHistory, solSparkline, sparkline, staleDays, priceHistory, PricePoint, changeSinceClose, solChangeSinceClose } from "./data/prices.ts";
import { tokenImages } from "./data/tokenMeta.ts";
import { ExitQuote, exitQuote } from "./data/jupiter.ts";
import { TokenIndicators, tokenIndicators } from "./data/tokenFacts.ts";
import { stats } from "./data/client.ts";
import { ATTRIBUTION } from "./attribution.ts";

const DAY = 86400;
const MIN_FLOW_EVENT_USD = 5;
/** Tokens given a price history, one request each. A token left out is left out of the week's money, so this is generous. */
const MAX_MOMENTS = 100; // transfers priced at the minute they moved: one request each, kept after the first time
const MIN_MOMENT_USD = 0.5;
const MAX_PRICED = 200;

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
  /** which tokens made the week, biggest first; with `otherUsd`, less swap costs, they add up to the performance */
  movers: { rows: (Mover & { symbol: string | null; imageUrl: string | null })[]; otherUsd: number };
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
  /** each run of broken days with why it began, newest first */
  breaks: BreakView[];
  /** dated rules: when they were first saved, and a looser set waiting for tomorrow. null = nothing saved */
  ruleLock: { since: string | null; pending: RuleVersion | null } | null;
  /** per rule, the day's worst value (highest for "at most" rules, lowest for "at least" rules), null when unknown; aligned with dayTs */
  ruleSeries: Record<string, (number | null)[]>;
  suggestions: LimitSuggestion;
  events: TimelineEvent[];
  dataNotes: string[];
  /** required credit lines: show `attribution.data` next to CoinGecko data and `attribution.quotes` next to exit values */
  attribution: typeof ATTRIBUTION;
  apiCalls: number;
}

/** One run of broken days and why it began. */
export interface BreakView {
  rule: keyof Rules;
  token?: string;
  symbol: string | null;
  /** the day it started and the last day it was broken */
  ts: number;
  untilTs: number;
  open: boolean;
  /** "before" = already broken when the history starts; null = cannot be told */
  cause: Cause | "before" | null;
  /** for a price break: the person also traded this token that day */
  alsoTraded: boolean;
  txs: string[];
}

const RULE_IS_HABIT = new Set<keyof Rules>(["maxSwapsPerWeek", "maxTradeUsd", "maxBuyAfterRisePct"]);

export interface ReviewOptions {
  weeks?: number;
  presetName?: string;
  rules?: Rules;
  /** previously saved daily rule checks keyed by UTC date (YYYY-MM-DD); only the facts observed then are reused */
  persisted?: Map<string, RuleCheck[]>;
  /** the person's dated rules, oldest first; when present each day is scored with the set in force that day */
  versions?: RuleVersion[];
}

export async function buildReview(address: string, opts: ReviewOptions = {}): Promise<Review> {
  const nWeeks = opts.weeks ?? 8;
  const fallbackRules = opts.rules ?? PRESETS.balanced;
  const presetName = opts.presetName ?? "balanced";
  const callsBefore = stats.calls;
  const now = Math.floor(Date.now() / 1000);
  const rules = rulesOn(opts.versions, isoDay(now), fallbackRules); // what is in force today
  const lastMid = dayStart(now);
  const nDays = nWeeks * 7;
  const earliest = lastMid - nDays * DAY;
  const notes: string[] = [];

  const [bal, tr, td] = await Promise.all([
    fetchBalances(address),
    fetchTransfers(address, earliest, now),
    fetchTrades(address, earliest, now),
  ]);
  if (tr.truncated || td.truncated) notes.push("Very active wallet: some history was capped, so older weeks may be incomplete.");

  // Token universe for historical prices: current holdings first, then tokens seen in activity.
  const activity = new Map<string, number>();
  for (const t of tr.transfers) activity.set(t.token, (activity.get(t.token) ?? 0) + 1);
  const held = bal.holdings.filter((h) => h.balance > 0);
  const universe = [
    ...new Set([
      ...held.filter((h) => h.balance * (h.priceUsd ?? 0) >= 1).map((h) => h.token),
      ...[...activity].sort((a, b) => b[1] - a[1]).map(([t]) => t),
      ...held.map((h) => h.token),
    ]),
  ].slice(0, MAX_PRICED);
  const closes = new Map<string, DailyCloses>();
  await mapLimit(universe, 6, async (t) => void closes.set(t, await dailyCloses(t)));
  if (universe.length >= MAX_PRICED) notes.push(`Only the ${MAX_PRICED} most relevant tokens were priced historically.`);

  const swaps: Swap[] = swapsFrom(td.legs, tr.transfers, (t, ts) => {
    if (kindOf(t) === "stable") return 1;
    const c = closes.get(t);
    return c ? priceAtTs(c, ts) : null;
  });
  const swapTxs = new Set(swaps.map((s) => s.tx));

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

  const symbols = new Map<string, string | null>(bal.holdings.map((h) => [h.token, h.symbol ?? null]));
  for (const t of tr.transfers) if (!symbols.has(t.token)) symbols.set(t.token, t.symbol ?? null);

  const signed = (t: Transfer) => (t.direction === "in" ? t.amount : -t.amount);

  /** Balances at a UTC midnight, replayed backward from current balances. */
  const snapshotAt = (mid: number): Snapshot =>
    rebuildSnapshot(mid, bal.holdings, tr.transfers, (t) => { const c = closes.get(t); return c ? priceAtMidnight(c, mid) : null; });
  const snapCache = new Map<number, Snapshot>();
  const snap = (mid: number) => snapCache.get(mid) ?? (snapCache.set(mid, snapshotAt(mid)), snapCache.get(mid)!);

  // Money sent in or out is valued at the minute it moved. A day's price can be far from it, and the difference would
  // read as a gain or a loss. The newest week is looked up first, then by size; anything left uses the day's price.
  const weekStart = lastMid - 6 * DAY;
  const since = weekStart - (nWeeks - 1) * 7 * DAY;
  const toPrice = tr.transfers
    .filter((t) => t.ts > since && !swapTxs.has(t.tx) && kindOf(t.token) !== "stable")
    .map((t) => {
      const c = closes.get(t.token);
      // the higher of the two daily prices, so a token that collapsed that day is not passed over as dust
      const usd = c ? t.amount * Math.max(priceAtTs(c, t.ts) ?? 0, priceAtMidnight(c, dayStart(t.ts)) ?? 0) : 0;
      return { t, usd };
    })
    .filter((x) => x.usd >= MIN_MOMENT_USD)
    .sort((a, b) => Number(b.t.ts > weekStart) - Number(a.t.ts > weekStart) || b.usd - a.usd);
  const wanted = [...new Map(toPrice.map(({ t }) => [momentKey(t.token, t.ts), t])).values()];
  const moment = new Map<string, number>();
  await mapLimit(wanted.slice(0, MAX_MOMENTS), 6, async (t) => {
    const p = await priceAtMoment(t.token, t.ts);
    if (p != null) moment.set(momentKey(t.token, t.ts), p);
  });
  if (wanted.length > MAX_MOMENTS) notes.push(`Only ${MAX_MOMENTS} transfers, the newest and largest first, are valued at the minute they moved; the rest use that day's price.`);
  /** What one unit was worth when this transfer happened; null when the token has no price history. */
  const priceOfMove = (t: Transfer) => {
    const c = closes.get(t.token);
    const day = c ? priceAtTs(c, t.ts) : null;
    return day == null ? null : moment.get(momentKey(t.token, t.ts)) ?? day;
  };

  // Weekly attribution, oldest first. The newest week is the last seven calendar days up to now, the same days the rings
  // show; older weeks sit end to end before it. Its end only prices tokens that have a history to compare with.
  const liveSnap: Snapshot = { ts: now, holdings: bal.holdings.map((h) => ({ ...h })) };
  // tokens sold out of are listed at zero with their latest price, as in the past snapshots
  const soldOut = rebuildSnapshot(now, bal.holdings, tr.transfers, (t) => { const c = closes.get(t); return c ? lastClose(c, now) : null; })
    .holdings.filter((h) => !bal.holdings.some((x) => x.token === h.token));
  const liveEnd: Snapshot = { ts: now, holdings: [...liveSnap.holdings.map((h) => (closes.get(h.token)?.size ? h : { ...h, priceUsd: null })), ...soldOut] };
  const weeks: WeekView[] = [];
  for (let k = nWeeks - 1; k >= 0; k--) {
    const t0 = weekStart - k * 7 * DAY;
    const t1 = k === 0 ? now : t0 + 7 * DAY;
    const flows: Flow[] = tr.transfers
      .filter((t) => t.ts > t0 && t.ts <= t1 && !swapTxs.has(t.tx))
      .map((t) => {
        const p = priceOfMove(t);
        return { ts: t.ts, tx: t.tx, token: t.token, amount: t.amount, usd: p == null ? null : p * t.amount, direction: t.direction };
      });
    const wSwaps = swaps.filter((s) => s.ts > t0 && s.ts <= t1);
    const input = { start: snap(t0), end: k === 0 ? liveEnd : snap(t1), flows, swaps: wSwaps };
    const p = splitWeekPnl(input);
    const m = weekMovers(input);
    weeks.push({
      startTs: t0, endTs: t1, result: computeWeek(input),
      pnl: { lockedInUsd: p.lockedInUsd, onPaperUsd: p.onPaperUsd, totalBeforeCostsUsd: p.totalBeforeCostsUsd },
      swaps: wSwaps.length, flows: flows.length,
      movers: { rows: m.rows.map((x) => ({ ...x, symbol: symbols.get(x.token) ?? null, imageUrl: null })), otherUsd: m.otherUsd },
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

  // logos for what is held, and for the biggest movers of the newest week even if they have been sold since
  const newest = weeks[weeks.length - 1].movers.rows;
  const images = await tokenImages([...new Set([...bal.holdings.filter((h) => h.balance > 0).map((h) => h.token), ...newest.slice(0, 8).map((x) => x.token)])].slice(0, 60));
  for (const x of newest) x.imageUrl = images.get(x.token) ?? null;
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
  // what each entry was judged with, kept so a break can be replayed the same way
  const dayRules: Rules[] = [];
  const dayFacts: Record<string, TokenFacts>[] = [];
  const snaps: Snapshot[] = [];
  for (let i = nDays - 1; i >= 0; i--) {
    const mid = lastMid - i * DAY;
    const s = snap(mid);
    const f: Record<string, TokenFacts> = {};
    for (const [t, now_] of Object.entries(factsNow)) f[t] = { ageDays: now_.ageDays != null ? now_.ageDays - (now - mid) / DAY : null };
    // a check saved that day knows holder share, exit cost and pool size; the verdict is still worked out here
    const saved = factsFromSaved(opts.persisted?.get(isoDay(mid)) ?? []);
    for (const [t, v] of Object.entries(saved.facts)) f[t] = { ...f[t], ...v };
    // a midnight check describes the day that just ended, so it is judged by that day's rules
    const r = rulesOn(opts.versions, isoDay(mid - DAY), fallbackRules);
    const checks = evaluateDay(s, r, f);
    if (saved.authorityShare != null && r.maxAuthorityPct != null) {
      for (const c of checks) if (c.rule === "maxAuthorityPct") Object.assign(c, { value: saved.authorityShare, status: saved.authorityShare > r.maxAuthorityPct ? "breach" : "ok" });
    }
    daily.push(checks);
    dayRules.push(r);
    dayFacts.push(f);
    snaps.push(s);
    dayTs.push(mid);
    maxShare.push(maxLongTailShare(s));
    dayValues.push(totalOf(s));
  }
  const today = evaluateDay(liveSnap, rules, factsNow);
  daily.push(today);
  dayRules.push(rules);
  dayFacts.push(factsNow);
  snaps.push(liveSnap);
  dayTs.push(now);
  maxShare.push(maxLongTailShare(liveSnap));
  dayValues.push(totalOf(liveSnap));


  // Habit rules come from the swap history, not from balances, so they are worked out for every day here.
  // How much a long-tail token had risen over the full day before a swap bought it (daily candles, so "the day before").
  const riseOf = (s: Swap): number | null => {
    if (kindOf(s.tokenOut) !== "other") return null;
    const c = closes.get(s.tokenOut);
    if (!c) return null;
    const day = dayStart(s.ts);
    const p1 = priceAtMidnight(c, day);
    const p0 = priceAtMidnight(c, day - DAY);
    return p1 != null && p0 != null && p0 > 0 ? (p1 / p0 - 1) * 100 : null;
  };
  daily.forEach((d, i) => d.push(...evaluateHabits(swaps, dayRules[i], dayTs[i], earliest, riseOf)));

  // Why each run of broken days began: replay that one day doing nothing, with only the swaps, with only the transfers.
  const last = daily.length - 1;
  const breaks: BreakView[] = breakRuns(daily).map((b) => {
    const i = b.start;
    const from = i > 0 ? dayTs[i - 1] : earliest;
    const inDay = (ts: number) => ts > from && ts <= dayTs[i];
    const moves: Move[] = tr.transfers
      .filter((t) => inDay(t.ts))
      .map((t) => ({ token: normMint(t.token), delta: signed(t), swap: swapTxs.has(t.tx), tx: t.tx }));
    let cause: Cause | "before" | null = null;
    let alsoTraded = false;
    if (RULE_IS_HABIT.has(b.rule)) cause = "trade";
    else if (i === 0) cause = "before";
    else {
      const found = causeOfBreak({
        before: snaps[i - 1], after: snaps[i], moves, rules: dayRules[i], facts: dayFacts[i],
        priceAt: (t) => { const c = closes.get(t); return c ? (i === last ? lastClose(c, now) : priceAtMidnight(c, dayTs[i])) : null; },
      }, b.rule, b.token);
      cause = found?.cause ?? null;
      alsoTraded = found?.alsoTraded ?? false;
    }
    const txs = [...new Set(moves.filter((m) => m.tx && (b.token == null || m.token === b.token)).map((m) => m.tx))];
    // entries before the last describe the day before their midnight, the same labelling the rest of the app uses
    const label = (k: number) => (k === last ? dayTs[k] : dayTs[k] - DAY);
    return {
      rule: b.rule, token: b.token, symbol: b.token ? symbols.get(b.token) ?? null : null,
      ts: label(i), untilTs: label(b.end), open: b.open, cause, alsoTraded,
      txs: cause === "price" || cause === "rule" || cause === "before" || cause == null ? [] : txs.slice(0, 3),
    };
  }).sort((a, b) => b.ts - a.ts);

  // for "at least" rules the worst value of a day is the lowest one
  const ruleSeries: Record<string, (number | null)[]> = {};
  for (const [k, limit] of Object.entries(rules)) {
    if (limit == null) continue;
    ruleSeries[k] = daily.map((d) => {
      const vs = d.filter((c) => c.rule === k && c.value != null).map((c) => c.value as number);
      return vs.length ? (MIN_RULES.has(k as keyof Rules) ? Math.min(...vs) : Math.max(...vs)) : null;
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
    const p = priceOfMove(t);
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
    "Past prices are the daily close at UTC midnight (last known price when a token has stopped trading); stablecoins are valued at $1 in history. Money sent in or out is valued at the price when it moved, and is an estimate.",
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
    // the last entry is now and entry k describes the day before its midnight, so seven days ago is 7 from the end
    today: withWeekAgo(today, daily[daily.length - 8] ?? []),
    observations: obs,
    weeks,
    ruleHistories: histories,
    breaks,
    ruleLock: opts.versions?.length
      ? {
          since: opts.versions[0].from > "1970-01-01" ? opts.versions[0].from : null,
          pending: opts.versions.find((v) => v.from > isoDay(now)) ?? null,
        }
      : null,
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
