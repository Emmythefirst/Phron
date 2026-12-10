import { Snapshot, USDC_MINT, kindOf, normMint } from "./types.ts";

export type Ring = "allocation" | "exposure" | "exitReady";

/** null = rule off */
export interface Rules {
  maxSingleTokenPct: number | null; // allocation: no single long-tail token above this share of wallet
  minUsdcPct: number | null; // allocation: keep at least this share in USDC
  minTokenAgeDays: number | null; // exposure
  maxTop10Pct: number | null; // exposure
  maxExitCostPct: number | null; // exit-ready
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
}

export interface RuleCheck {
  rule: keyof Rules;
  ring: Ring;
  status: "ok" | "breach" | "unknown";
  value: number | null;
  limit: number;
  token?: string;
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
    const usdc = priced.filter((h) => normMint(h.token) === USDC_MINT).reduce((s, h) => s + h.balance * h.priceUsd!, 0);
    const pct = (usdc / total) * 100;
    out.push({ rule: "minUsdcPct", ring: "allocation", status: pct < rules.minUsdcPct ? "breach" : "ok", value: pct, limit: rules.minUsdcPct });
  }

  for (const h of longTail) {
    const t = normMint(h.token);
    const f = facts[t] ?? {};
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
export function summariseRings(days: RuleCheck[][]): { rings: Record<Ring, RingSummary>; kept: number; total: number } {
  const rings: Record<Ring, RingSummary> = {
    allocation: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
    exposure: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
    exitReady: { keptDays: 0, totalDays: days.length, unknownDays: 0 },
  };
  for (const day of days) {
    for (const ring of Object.keys(rings) as Ring[]) {
      const cs = day.filter((c) => c.ring === ring);
      if (cs.some((c) => c.status === "breach")) continue;
      if (cs.length === 0 || cs.every((c) => c.status === "unknown")) rings[ring].unknownDays++;
      else rings[ring].keptDays++;
    }
  }
  const kept = Object.values(rings).reduce((s, r) => s + r.keptDays, 0);
  const total = Object.values(rings).reduce((s, r) => s + r.totalDays, 0);
  return { rings, kept, total };
}
