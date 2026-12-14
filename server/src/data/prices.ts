import { cgGet } from "./client.ts";
import { SOL_MINT, USDC_MINT, USDT_MINT } from "../engine/types.ts";

const DAY = 86400;
const TTL = 10 * 60 * 1000;

/** day-start unix ts -> close price in USD */
export type DailyCloses = Map<number, number>;
const cache = new Map<string, { at: number; v: DailyCloses }>();

export const dayStart = (ts: number) => Math.floor(ts / DAY) * DAY;

/**
 * A daily market chart stamps each price at 00:00 UTC, which is the close of the day before; its last point is now.
 * Turned into the same "day -> close" shape the pool candles have.
 */
export function closesFromChart(points: [number, number][], nowTs: number): DailyCloses {
  const m: DailyCloses = new Map();
  for (const [ms, price] of points) {
    const ts = Math.floor(Number(ms) / 1000);
    if (!(Number(price) > 0) || !Number.isFinite(ts)) continue;
    m.set(ts === dayStart(ts) ? ts - DAY : dayStart(Math.min(ts, nowTs)), Number(price));
  }
  return m;
}

/** Daily candles for a token's most liquid pool. Gaps are filled with the prior close. */
export async function dailyCloses(token: string, days = 70): Promise<DailyCloses> {
  const hit = cache.get(token);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const m: DailyCloses = new Map();
  if (token === USDC_MINT || token === USDT_MINT) {
    // stablecoins are valued at $1 in history (stated in the data notes)
    const today = dayStart(Date.now() / 1000);
    for (let i = 0; i <= days; i++) m.set(today - i * DAY, 1);
  } else if (token === SOL_MINT) {
    // wrapped SOL's top pool can be days old, which would leave SOL unpriced before it: use SOL's own market history
    try {
      const r = await cgGet("/coins/solana/market_chart", { vs_currency: "usd", days, interval: "daily" });
      for (const [t, p] of closesFromChart(r.prices ?? [], Math.floor(Date.now() / 1000))) m.set(t, p);
    } catch {
      return m; // not cached: without SOL's history every past figure is wrong, so try again next time
    }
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

/** The chart point closest to `ts`. */
export function nearestPrice(points: [number, number][], ts: number): number | null {
  let best: { gap: number; price: number } | null = null;
  for (const [ms, price] of points) {
    const gap = Math.abs(Number(ms) / 1000 - ts);
    if (Number(price) > 0 && (!best || gap < best.gap)) best = { gap, price: Number(price) };
  }
  return best?.price ?? null;
}

// a past minute's price never changes, so it is only asked for once
const moments = new Map<string, number>();
export const momentKey = (token: string, ts: number) => `${token}:${Math.floor(ts / 60)}`;

/**
 * The price at the minute something happened: SOL from its market chart, other tokens from the last one-minute candle
 * of their pool. null when that cannot be had, and the caller falls back to the day's price.
 */
export async function priceAtMoment(token: string, ts: number): Promise<number | null> {
  const key = momentKey(token, ts);
  const hit = moments.get(key);
  if (hit != null) return hit;
  let price: number | null = null;
  try {
    if (token === SOL_MINT) {
      const r = await cgGet("/coins/solana/market_chart/range", { vs_currency: "usd", from: ts - 3 * 3600, to: ts + 3600 });
      price = nearestPrice(r.prices ?? [], ts);
    } else {
      const r = await cgGet(`/onchain/networks/solana/tokens/${token}/ohlcv/minute`, {
        aggregate: 1, limit: 1, before_timestamp: ts + 1, currency: "usd", include_inactive_source: true,
      });
      const close = Number(r.data?.attributes?.ohlcv_list?.[0]?.[4]);
      price = Number.isFinite(close) && close > 0 ? close : null;
    }
  } catch {
    return null;
  }
  if (price != null) {
    if (moments.size >= 5000) moments.clear();
    moments.set(key, price);
  }
  return price;
}

/** Days since the token last traded, per the latest candle. null = no candles at all. */
export function staleDays(c: DailyCloses, nowTs: number): number | null {
  const last = latestAtOrBefore(c, nowTs);
  return last ? Math.max(0, Math.floor((nowTs - last.at) / DAY)) : null;
}

/**
 * The last `days` daily closes ending today, oldest first, for a tiny trend line.
 * null when the price is stale (the token has not traded for over a week), when there are too few
 * candles, or when nothing moved: a flat or dead line says nothing and is not drawn.
 */
export function sparkline(c: DailyCloses, nowTs: number, days = 14): number[] | null {
  const stale = staleDays(c, nowTs);
  if (stale == null || stale > 7) return null;
  const today = dayStart(nowTs);
  const out: number[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const p = latestAtOrBefore(c, today - i * DAY);
    if (p) out.push(p.price);
  }
  if (out.length < 5 || new Set(out).size < 2) return null;
  return out;
}

let solCache: { at: number; v: number[] | null } | null = null;

/** SOL's own trend line from CoinGecko's market chart (the wrapped-SOL pool has too few candles to draw one). */
export async function solSparkline(): Promise<number[] | null> {
  if (solCache && Date.now() - solCache.at < TTL) return solCache.v;
  let v: number[] | null = null;
  try {
    const r = await cgGet("/coins/solana/market_chart", { vs_currency: "usd", days: 14, interval: "daily" });
    const pts = (r.prices ?? []).map((p: [number, number]) => Number(p[1])).filter((n: number) => Number.isFinite(n) && n > 0);
    v = pts.length >= 5 && new Set(pts).size >= 2 ? pts.slice(-14) : null;
  } catch {
    v = null;
  }
  solCache = { at: Date.now(), v };
  return v;
}

/** The close of the latest candle at or before `nowTs`: the last price the token actually traded at. */
export function lastClose(c: DailyCloses, nowTs: number): number | null {
  return latestAtOrBefore(c, nowTs)?.price ?? null;
}

/** Tokens that have not traded for this many days are valued at their last traded price instead of a live mark. */
export const STALE_AFTER_DAYS = 7;

export interface PricePoint { ts: number; price: number }

/**
 * How far a price has moved since yesterday's close (00:00 UTC), in percent. Daily candles are all this has to go on,
 * so it is "today so far", not a rolling 24 hours. null when yesterday has no candle (the token did not trade) or the live price is missing.
 */
export function changeSinceClose(c: DailyCloses, nowTs: number, live: number | null): number | null {
  const prev = c.get(dayStart(nowTs) - DAY);
  if (prev == null || prev <= 0 || live == null || !(live > 0)) return null;
  return (live / prev - 1) * 100;
}

/** The same for SOL, from its daily market chart: the first point stamped today is the 00:00 UTC price, i.e. yesterday's close. */
export function solChangeSinceClose(hist: PricePoint[] | null, nowTs: number, live: number | null): number | null {
  const mid = hist?.find((p) => p.ts === dayStart(nowTs));
  if (!mid || !(mid.price > 0) || live == null || !(live > 0)) return null;
  return (live / mid.price - 1) * 100;
}

/** Up to `days` daily closes ending today, for a token price chart. null when the price is stale, thin or flat. */
export function priceHistory(c: DailyCloses, nowTs: number, days = 60): PricePoint[] | null {
  const stale = staleDays(c, nowTs);
  if (stale == null || stale > STALE_AFTER_DAYS) return null;
  const today = dayStart(nowTs);
  const out: PricePoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const ts = today - i * DAY;
    const p = latestAtOrBefore(c, ts);
    if (p && p.at >= today - (days + 5) * DAY) out.push({ ts, price: p.price });
  }
  if (out.length < 5 || new Set(out.map((x) => x.price)).size < 2) return null;
  return out;
}

let solHistCache: { at: number; v: PricePoint[] | null } | null = null;

/** SOL's daily prices for the last 60 days from CoinGecko's market chart. */
export async function solHistory(): Promise<PricePoint[] | null> {
  if (solHistCache && Date.now() - solHistCache.at < TTL) return solHistCache.v;
  let v: PricePoint[] | null = null;
  try {
    const r = await cgGet("/coins/solana/market_chart", { vs_currency: "usd", days: 60, interval: "daily" });
    const pts: PricePoint[] = (r.prices ?? [])
      .map((p: [number, number]) => ({ ts: dayStart(Math.floor(Number(p[0]) / 1000)), price: Number(p[1]) }))
      .filter((p: PricePoint) => Number.isFinite(p.price) && p.price > 0);
    v = pts.length >= 5 && new Set(pts.map((x) => x.price)).size >= 2 ? pts.slice(-60) : null;
  } catch {
    v = null;
  }
  solHistCache = { at: Date.now(), v };
  return v;
}
