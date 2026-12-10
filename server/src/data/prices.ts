import { cgGet } from "./client.ts";
import { USDC_MINT, USDT_MINT } from "../engine/types.ts";

const DAY = 86400;
const TTL = 10 * 60 * 1000;

/** day-start unix ts -> close price in USD */
export type DailyCloses = Map<number, number>;
const cache = new Map<string, { at: number; v: DailyCloses }>();

export const dayStart = (ts: number) => Math.floor(ts / DAY) * DAY;

/** Daily candles for a token's most liquid pool. Gaps are filled with the prior close. */
export async function dailyCloses(token: string, days = 70): Promise<DailyCloses> {
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const m: DailyCloses = new Map();
  if (token === USDC_MINT || token === USDT_MINT) {
    // stablecoins are valued at $1 in history (stated in the data notes)
    const today = dayStart(Date.now() / 1000);
    for (let i = 0; i <= days; i++) m.set(today - i * DAY, 1);
  } else {
    try {
      // include_inactive_source: tokens whose pools stopped trading return 404 without it
      const r = await cgGet(`/onchain/networks/solana/tokens/${token}/ohlcv/day`, {
        aggregate: 1, limit: days, currency: "usd", include_inactive_source: true,
      });
      for (const c of r.data?.attributes?.ohlcv_list ?? []) {
        const close = Number(c[4]);
        if (Number.isFinite(close) && close > 0) m.set(Number(c[0]), close);
      }
    } catch {
      /* unpriceable: leave the map empty, callers get null */
    }
  }
  cache.set(token, { at: Date.now(), v: m });
  return m;
}

/** Latest candle at or before `ts` (forward fill: a token that stopped trading keeps its last known price). */
function latestAtOrBefore(c: DailyCloses, ts: number): { at: number; price: number } | null {
  let best: { at: number; price: number } | null = null;
  for (const [t, p] of c) if (t <= ts && (!best || t > best.at)) best = { at: t, price: p };
  return best;
}

/** Price at a UTC midnight boundary = close of the previous day's candle (last known price if none). */
export function priceAtMidnight(c: DailyCloses, midnight: number): number | null {
  return latestAtOrBefore(c, midnight - DAY)?.price ?? null;
}

/** Approximate price at an arbitrary timestamp = close of the candle containing it (estimated). */
export function priceAtTs(c: DailyCloses, ts: number): number | null {
  return latestAtOrBefore(c, dayStart(ts))?.price ?? null;
}

/** Days since the token last traded, per the latest candle. null = no candles at all. */
export function staleDays(c: DailyCloses, nowTs: number): number | null {
  const last = latestAtOrBefore(c, nowTs);
  return last ? Math.max(0, Math.floor((nowTs - last.at) / DAY)) : null;
}
