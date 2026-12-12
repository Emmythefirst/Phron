import { pct, usd } from "./format";
import type { Review, RuleCheck, RuleKey } from "./types";

/** How much room a kept rule still has. Arithmetic on today's holdings, never a forecast. */
export interface Room {
  key: string;
  rule: RuleKey;
  token?: string;
  symbol: string | null;
  /** 0 = nowhere near, 1 = at the limit */
  used: number;
  /** close enough to mention as such: within 3 points, one swap or one token */
  near: boolean;
  title: string;
  detail: string;
}

/**
 * The price rise, with everything else flat, that takes a slice from `share` to `limit` (both fractions of the wallet).
 * The slice grows, and so does the total: share(1+r) / (1 + share*r) = limit.
 */
export function riseToBreak(share: number, limit: number): number | null {
  if (!(share > 0) || !(limit > 0) || limit >= 1 || share > limit) return null;
  return (limit - share) / (share * (1 - limit));
}

/** For an "at least" share (stablecoins): the rise in everything else that dilutes it down to the floor. */
export function riseElsewhereToBreak(share: number, floor: number): number | null {
  if (!(floor > 0) || !(share < 1) || share < floor) return null;
  return (share * (1 - floor)) / (floor * (1 - share)) - 1;
}

/** A rise as people read it; beyond +1000% it stops meaning anything, so it is left out. */
/** The gap between two percentages is in points: 3.1% against 5% leaves 1.9 points, not 1.9%. */
const gap = (n: number) => { const v = Math.round(n * 10) / 10; return `${v} ${v === 1 ? "point" : "points"}`; };

const rise = (r: number | null) => (r == null || r > 10 ? null : `${Math.max(1, Math.round(r * 100))}%`);

function roomFor(c: RuleCheck, symbol: string | null): Room | null {
  const v = c.value, L = c.limit;
  if (c.status !== "ok" || v == null || L == null) return null;
  const s = symbol ?? "this token";
  const base = { key: `${c.rule}:${c.token ?? ""}`, rule: c.rule, token: c.token, symbol };
  const atMost = () => (L > 0 ? v / L : 0);
  const points = () => Math.abs(L - v) <= 3;
  switch (c.rule) {
    case "maxSingleTokenPct": {
      const r = rise(riseToBreak(v / 100, L / 100));
      return { ...base, used: atMost(), near: points(), title: `${s} is ${pct(v)} of your wallet, limit ${pct(L, 0)}`, detail: r ? `A ${r} rise in ${s} would break it, with everything else flat.` : "A price move alone is unlikely to break it." };
    }
    case "maxLongTailPct": {
      const r = rise(riseToBreak(v / 100, L / 100));
      return { ...base, used: atMost(), near: points(), title: `Long-tail tokens are ${pct(v)}, limit ${pct(L, 0)}`, detail: r ? `A ${r} rise across them would break it, with everything else flat.` : "A price move alone is unlikely to break it." };
    }
    case "minUsdcPct": {
      if (L <= 0) return null;
      const r = rise(riseElsewhereToBreak(v / 100, L / 100));
      return { ...base, used: v > 0 ? L / v : 1, near: points(), title: `Stablecoins are ${pct(v)}, floor ${pct(L, 0)}`, detail: r ? `A ${r} rise in everything else would break it.` : "A price move alone is unlikely to break it." };
    }
    case "maxExitCostPct": return { ...base, used: atMost(), near: points(), title: `Selling ${s} costs ${pct(v)}, limit ${pct(L, 0)}`, detail: `${gap(L - v)} of room, on today's quote.` };
    case "maxTop10Pct": return { ...base, used: atMost(), near: points(), title: `${s} top-10 holders own ${pct(v, 0)}, limit ${pct(L, 0)}`, detail: `${gap(L - v)} of room.` };
    case "maxAuthorityPct": return { ...base, used: atMost(), near: points(), title: `${pct(v)} in tokens the creator can still change, limit ${pct(L, 0)}`, detail: `${gap(L - v)} of room.` };
    case "maxTokenCount": return { ...base, used: atMost(), near: L - v <= 1, title: `${v} long-tail tokens, limit ${L}`, detail: L - v === 0 ? "One more would break it." : `Room for ${L - v} more.` };
    case "maxSwapsPerWeek": return { ...base, used: atMost(), near: L - v <= 1, title: `${v} swaps in the last 7 days, limit ${L}`, detail: L - v === 0 ? "One more would break it." : `Room for ${L - v} more in this window.` };
    case "minSolReserve": return { ...base, used: v > 0 ? L / v : 1, near: v > 0 && L / v >= 0.8, title: `${v.toFixed(3)} SOL held, floor ${L}`, detail: `${(v - L).toFixed(3)} SOL of room for fees.` };
    case "minLiquidityUsd": return { ...base, used: v > 0 ? L / v : 1, near: v > 0 && L / v >= 0.8, title: `${s} has ${usd(v)} of liquidity, floor ${usd(L)}`, detail: v > 0 ? `It could shrink ${pct((1 - L / v) * 100, 0)} before it breaks.` : "" };
    default: return null;
  }
}

/** Kept rules closest to their limits first. Ones using less than a quarter of their limit are not worth mentioning. */
export function headroom(r: Review): Room[] {
  const names = new Map(r.now.holdings.map((h) => [h.token, h.symbol]));
  return r.today
    .map((c) => roomFor(c, c.token ? names.get(c.token) ?? null : null))
    .filter((x): x is Room => x != null && (x.used >= 0.25 || x.near))
    .sort((a, b) => Number(b.near) - Number(a.near) || b.used - a.used);
}
