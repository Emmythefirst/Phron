import { computeWeek, mergeSnapshot, WeekInput } from "./week.ts";
import { normMint } from "./types.ts";

export interface TokenPnl {
  token: string;
  realizedUsd: number; // "locked in": sells this week vs average cost of the position
  onPaperUsd: number; // change on what is still held (and any unsold remainder)
  totalUsd: number;
  /** value of this token got and given up in swaps during the week */
  boughtUsd: number;
  soldUsd: number;
}

export interface WeekPnl {
  lockedInUsd: number;
  onPaperUsd: number;
  /** locked in + on paper. Equals performance + execution cost (P&L before swap costs). */
  totalBeforeCostsUsd: number;
  perToken: TokenPnl[];
}

/**
 * Week-scoped realised vs unrealised, using only data inside the week.
 * Cost basis of a token = start-of-week balance at the start price, plus in-week buys and
 * deposits at their value. Realised = proceeds of sells minus average basis x amount sold.
 * This is NOT lifetime PnL (CoinGecko's PnL endpoint is lifetime and excludes SOL).
 */
export function splitWeekPnl(input: WeekInput): WeekPnl {
  const s0 = mergeSnapshot(input.start);
  const s1 = mergeSnapshot(input.end);
  const excluded = new Set(computeWeek(input).unpriced.map((u) => u.token));
  // a token bought and sold (or received and sent) inside the week is in neither snapshot, so trades and transfers count too
  const moved = [...input.swaps.flatMap((s) => [s.tokenIn, s.tokenOut]), ...input.flows.map((f) => f.token)].map(normMint);
  const tokens = [...new Set([...s0.keys(), ...s1.keys(), ...moved])].filter((t) => !excluded.has(t));

  const perToken: TokenPnl[] = [];
  for (const tok of tokens) {
    const a = s0.get(tok);
    const b = s1.get(tok);
    const b0 = a?.balance ?? 0;
    const P0 = a?.price ?? 0;
    const b1 = b?.balance ?? 0;
    const P1 = b?.price ?? 0;

    let flowNet = 0;
    let inflowAmt = 0;
    let inflowUsd = 0;
    for (const f of input.flows) {
      if (normMint(f.token) !== tok || f.usd == null) continue;
      if (f.direction === "in") {
        flowNet += f.usd;
        inflowAmt += f.amount;
        inflowUsd += f.usd;
      } else flowNet -= f.usd;
    }
    let soldUsd = 0, soldAmt = 0, boughtUsd = 0, boughtAmt = 0;
    for (const s of input.swaps) {
      if (s.inUsd == null || s.outUsd == null) continue;
      if (s.tokenIn === tok) { soldUsd += s.inUsd; soldAmt += s.amountIn; }
      if (s.tokenOut === tok) { boughtUsd += s.outUsd; boughtAmt += s.amountOut; }
    }

    const basisAmt = b0 + boughtAmt + inflowAmt;
    const avgBasis = basisAmt > 0 ? (b0 * P0 + boughtUsd + inflowUsd) / basisAmt : 0;
    const realized = soldAmt > 0 ? soldUsd - soldAmt * avgBasis : 0;
    const total = b1 * P1 - b0 * P0 - flowNet + soldUsd - boughtUsd;
    perToken.push({ token: tok, realizedUsd: realized, onPaperUsd: total - realized, totalUsd: total, boughtUsd, soldUsd });
  }

  const lockedIn = perToken.reduce((s, t) => s + t.realizedUsd, 0);
  const onPaper = perToken.reduce((s, t) => s + t.onPaperUsd, 0);
  return { lockedInUsd: lockedIn, onPaperUsd: onPaper, totalBeforeCostsUsd: lockedIn + onPaper, perToken };
}

export interface Mover {
  token: string;
  /** what this token added to or took from the week, before swap costs */
  usd: number;
  /** what the person did with it; "price" = nothing, the price moved it */
  how: "price" | "bought" | "sold" | "traded";
}

/**
 * Which tokens made the week. The rows, plus `otherUsd`, less swap costs, equal the week's performance exactly.
 * `otherUsd` is what came from swapping tokens that have no price, so it cannot be put against a name.
 */
export function weekMovers(input: WeekInput): { rows: Mover[]; otherUsd: number } {
  const w = computeWeek(input);
  const { perToken } = splitWeekPnl(input);
  const rows = perToken
    .filter((t) => Math.abs(t.totalUsd) >= 0.005)
    .map((t): Mover => ({
      token: t.token,
      usd: t.totalUsd,
      how: t.boughtUsd > 0 && t.soldUsd > 0 ? "traded" : t.boughtUsd > 0 ? "bought" : t.soldUsd > 0 ? "sold" : "price",
    }))
    .sort((a, b) => Math.abs(b.usd) - Math.abs(a.usd));
  const other = w.performanceUsd + w.executionCostUsd - perToken.reduce((s, t) => s + t.totalUsd, 0);
  return { rows, otherUsd: Math.abs(other) < 0.005 ? 0 : other };
}

