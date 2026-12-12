import { Snapshot, Swap, USDC_MINT, kindOf, normMint } from "./types.ts";

export type Ring = "allocation" | "exposure" | "exitReady" | "habits";

/** null = rule off */
export interface Rules {
  maxSingleTokenPct: number | null; // allocation: no single long-tail token above this share of wallet
  minUsdcPct: number | null; // allocation: keep at least this share in USDC
  minTokenAgeDays: number | null; // exposure
  maxTop10Pct: number | null; // exposure
  maxExitCostPct: number | null; // exit-ready
  /** habits (optional: absent or null = off). At most this many swaps in any 7 days. */
  maxSwapsPerWeek?: number | null;
  /** habits (optional: absent or null = off). No single swap larger than this many dollars in a day. */
  maxTradeUsd?: number | null;
  /** habits (optional). No buying a long-tail token that rose more than this percent the day before. */
  maxBuyAfterRisePct?: number | null;
  /** allocation (optional). Hold at most this many long-tail tokens worth at least one dollar. */
  maxTokenCount?: number | null;
  /** allocation (optional). At most this share of the wallet in long-tail tokens in total. */
  maxLongTailPct?: number | null;
  /** exit-ready (optional). Keep at least this much SOL for fees. */
  minSolReserve?: number | null;
  /** exposure (optional). A token's biggest pool must hold at least this many dollars. */
  minLiquidityUsd?: number | null;
  /** exposure (optional). At most this share of the wallet in tokens whose creator can still mint or freeze. */
  maxAuthorityPct?: number | null;
}

export const PRESETS: Record<"careful" | "balanced" | "bold", Rules> = {
  careful: { maxSingleTokenPct: 10, minUsdcPct: 10, minTokenAgeDays: 30, maxTop10Pct: 40, maxExitCostPct: 3 },
  balanced: { maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5 },
  bold: { maxSingleTokenPct: 35, minUsdcPct: 0, minTokenAgeDays: 1, maxTop10Pct: 70, maxExitCostPct: 10 },
};

/** Observed facts about a token on a given day. Missing = unknown (not a breach). */
export interface TokenFacts {
  ageDays?: number | null;
  top10Pct?: number | null;
  exitCostPct?: number | null;
  /** dollars in the token's biggest pool */
  liquidityUsd?: number | null;
  /** true when the creator can still mint or freeze the token; null = unknown */
  authoritySet?: boolean | null;
}

export interface RuleCheck {
  rule: keyof Rules;
  ring: Ring;
  status: "ok" | "breach" | "unknown";
  value: number | null;
  limit: number;
  token?: string;
  /** broken checks only: what the same rule and token read seven days earlier; absent when that day could not tell */
  weekAgo?: number;
}

export function evaluateDay(snap: Snapshot, rules: Rules, facts: Record<string, TokenFacts> = {}): RuleCheck[] {
  const priced = snap.holdings.filter((h) => h.priceUsd != null && h.balance > 0);
  const total = priced.reduce((s, h) => s + h.balance * h.priceUsd!, 0);
  const out: RuleCheck[] = [];
  if (total <= 0) return out;

  const longTail = priced.filter((h) => kindOf(h.token) === "other");

  if (rules.maxSingleTokenPct != null) {
    for (const h of longTail) {
      const pct = ((h.balance * h.priceUsd!) / total) * 100;
      out.push({
        rule: "maxSingleTokenPct", ring: "allocation", token: normMint(h.token),
        status: pct > rules.maxSingleTokenPct ? "breach" : "ok", value: pct, limit: rules.maxSingleTokenPct,
      });
    }
  }
  if (rules.minUsdcPct != null) {
    // every stablecoin counts toward the cushion, not only USDC
    const usdc = priced.filter((h) => kindOf(h.token) === "stable").reduce((s, h) => s + h.balance * h.priceUsd!, 0);
    const pct = (usdc / total) * 100;
    out.push({ rule: "minUsdcPct", ring: "allocation", status: pct < rules.minUsdcPct ? "breach" : "ok", value: pct, limit: rules.minUsdcPct });
  }

  if (rules.maxTokenCount != null) {
    const n = longTail.filter((h) => h.balance * h.priceUsd! >= 1).length;
    out.push({ rule: "maxTokenCount", ring: "allocation", status: n > rules.maxTokenCount ? "breach" : "ok", value: n, limit: rules.maxTokenCount });
  }
  if (rules.maxLongTailPct != null) {
    const share = (longTail.reduce((s, h) => s + h.balance * h.priceUsd!, 0) / total) * 100;
    out.push({ rule: "maxLongTailPct", ring: "allocation", status: share > rules.maxLongTailPct ? "breach" : "ok", value: share, limit: rules.maxLongTailPct });
  }
  if (rules.minSolReserve != null) {
    const sol = snap.holdings.filter((h) => kindOf(h.token) === "sol").reduce((s, h) => s + h.balance, 0);
    out.push({ rule: "minSolReserve", ring: "exitReady", status: sol < rules.minSolReserve ? "breach" : "ok", value: sol, limit: rules.minSolReserve });
  }
  if (rules.maxAuthorityPct != null) {
    const known = longTail.filter((h) => facts[normMint(h.token)]?.authoritySet != null);
    if (known.length === 0) out.push({ rule: "maxAuthorityPct", ring: "exposure", status: "unknown", value: null, limit: rules.maxAuthorityPct });
    else {
      const risky = known.filter((h) => facts[normMint(h.token)]?.authoritySet === true).reduce((s, h) => s + h.balance * h.priceUsd!, 0);
      const share = (risky / total) * 100;
      out.push({ rule: "maxAuthorityPct", ring: "exposure", status: share > rules.maxAuthorityPct ? "breach" : "ok", value: share, limit: rules.maxAuthorityPct });
    }
  }

  for (const h of longTail) {
    const t = normMint(h.token);
    const f = facts[t] ?? {};
    if (rules.minLiquidityUsd != null) {
      out.push({
        rule: "minLiquidityUsd", ring: "exposure", token: t, limit: rules.minLiquidityUsd,
        value: f.liquidityUsd ?? null,
        status: f.liquidityUsd == null ? "unknown" : f.liquidityUsd < rules.minLiquidityUsd ? "breach" : "ok",
      });
    }
    if (rules.minTokenAgeDays != null) {
      out.push({
        rule: "minTokenAgeDays", ring: "exposure", token: t, limit: rules.minTokenAgeDays,
        value: f.ageDays ?? null,
        status: f.ageDays == null ? "unknown" : f.ageDays < rules.minTokenAgeDays ? "breach" : "ok",
      });
    }
    if (rules.maxTop10Pct != null) {
      out.push({
        rule: "maxTop10Pct", ring: "exposure", token: t, limit: rules.maxTop10Pct,
        value: f.top10Pct ?? null,
        status: f.top10Pct == null ? "unknown" : f.top10Pct > rules.maxTop10Pct ? "breach" : "ok",
      });
    }
    if (rules.maxExitCostPct != null) {
      out.push({
        rule: "maxExitCostPct", ring: "exitReady", token: t, limit: rules.maxExitCostPct,
        value: f.exitCostPct ?? null,
        status: f.exitCostPct == null ? "unknown" : f.exitCostPct > rules.maxExitCostPct ? "breach" : "ok",
      });
    }
  }
  return out;
}

const DAY_S = 86400;

/**
 * Habit rules look at what you did, not what you hold. They are evaluated from the swap history for the moment `endTs`
 * (a saved midnight check, or now). A window that starts before the history we have is unknown, never a guess.
 *  - maxSwapsPerWeek: swaps in the 7 days up to endTs.
 *  - maxTradeUsd: the largest single swap in the 24 hours up to endTs. A quiet day keeps the rule.
 */
export function evaluateHabits(swaps: Swap[], rules: Rules, endTs: number, historyStart: number, riseOf: (s: Swap) => number | null = () => null): RuleCheck[] {
  const out: RuleCheck[] = [];
  if (rules.maxSwapsPerWeek != null) {
    const limit = rules.maxSwapsPerWeek;
    const from = endTs - 7 * DAY_S;
    if (from < historyStart) out.push({ rule: "maxSwapsPerWeek", ring: "habits", status: "unknown", value: null, limit });
    else {
      const n = swaps.filter((s) => s.ts > from && s.ts <= endTs).length;
      out.push({ rule: "maxSwapsPerWeek", ring: "habits", status: n > limit ? "breach" : "ok", value: n, limit });
    }
  }
  if (rules.maxTradeUsd != null) {
    const limit = rules.maxTradeUsd;
    const from = endTs - DAY_S;
    if (from < historyStart) out.push({ rule: "maxTradeUsd", ring: "habits", status: "unknown", value: null, limit });
    else {
      const day = swaps.filter((s) => s.ts > from && s.ts <= endTs);
      if (day.length === 0) out.push({ rule: "maxTradeUsd", ring: "habits", status: "ok", value: 0, limit });
      else {
        const sizes = day.map((s) => s.inUsd ?? s.outUsd).filter((n): n is number => n != null);
        if (sizes.length === 0) out.push({ rule: "maxTradeUsd", ring: "habits", status: "unknown", value: null, limit });
        else {
          const big = Math.max(...sizes);
          out.push({ rule: "maxTradeUsd", ring: "habits", status: big > limit ? "breach" : "ok", value: big, limit });
        }
      }
    }
  }
  if (rules.maxBuyAfterRisePct != null) {
    const limit = rules.maxBuyAfterRisePct;
    const from = endTs - DAY_S;
    if (from < historyStart) out.push({ rule: "maxBuyAfterRisePct", ring: "habits", status: "unknown", value: null, limit });
    else {
      // riseOf is null for a swap that is not a buy of a long-tail token with price history: those are left out, not guessed
      const rises = swaps.filter((s) => s.ts > from && s.ts <= endTs).map(riseOf).filter((n): n is number => n != null);
      if (rises.length === 0) out.push({ rule: "maxBuyAfterRisePct", ring: "habits", status: "ok", value: 0, limit });
      else {
        const worst = Math.max(...rises);
        out.push({ rule: "maxBuyAfterRisePct", ring: "habits", status: worst > limit ? "breach" : "ok", value: worst, limit });
      }
    }
  }
  return out;
}

export interface RingSummary {
  keptDays: number;
  totalDays: number;
  unknownDays: number;
}

/**
 * days: one entry per day (up to 7), each the list of checks for that day.
 * A ring-day is kept unless some check in that ring breached. A ring-day with no
 * evaluable check at all counts as unknown, not kept and not broken.
 */
export function summariseRings(days: RuleCheck[][]): { rings: Partial<Record<Ring, RingSummary>> & Record<"allocation" | "exposure" | "exitReady", RingSummary>; kept: number; total: number } {
  const rings: Partial<Record<Ring, RingSummary>> & Record<"allocation" | "exposure" | "exitReady", RingSummary> = {
    allocation: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
    exposure: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
    exitReady: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
  };
  // the Habits ring exists only while a habit rule is switched on
  if (days.some((d) => d.some((c) => c.ring === "habits"))) rings.habits = { keptDays: 0, totalDays: days.length, unknownDays: 0 };
  for (const day of days) {
    for (const ring of Object.keys(rings) as Ring[]) {
      const sum = rings[ring]!;
      const cs = day.filter((c) => c.ring === ring);
      if (cs.some((c) => c.status === "breach")) continue;
      if (cs.length === 0 || cs.every((c) => c.status === "unknown")) sum.unknownDays++;
      else sum.keptDays++;
    }
  }
  const kept = Object.values(rings).reduce((s, r) => s + r!.keptDays, 0);
  const total = Object.values(rings).reduce((s, r) => s + r!.totalDays, 0);
  return { rings, kept, total };
}

/** Rule-days that could actually be checked: the total less the days a ring had no data. This is the number people see as "X of Y". */
export function knownRuleDays(s: ReturnType<typeof summariseRings>): number {
  return s.total - Object.values(s.rings).reduce((n, x) => n + (x?.unknownDays ?? 0), 0);
}
