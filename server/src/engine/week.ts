import { Flow, Holding, Snapshot, Swap, normMint } from "./types.ts";

export interface WeekInput {
  start: Snapshot; // t0
  end: Snapshot; // t1
  flows: Flow[]; // external, non-swap transfers between t0 and t1
  swaps: Swap[];
}

export interface WeekResult {
  startValueUsd: number; // V(t0)
  endValueUsd: number; // V(t1)
  inflowsUsd: number;
  outflowsUsd: number;
  performanceUsd: number; // V1 - V0 - (in - out)
  holdValueUsd: number; // H: start balances at end prices
  /** price movement: H - V0, plus what money sent in or out during the week moved in price */
  marketEffectUsd: number;
  tradingEffectNetUsd: number; // V1 - netFlows - H
  executionCostUsd: number; // sum(inUsd - outUsd) over priced swaps
  tradingEffectBeforeCostsUsd: number; // net + costs
  identityGapUsd: number; // market + trading(net) - performance; must be ~0
  unpriced: { token: string; symbol?: string | null; reason: string }[];
  excludedFlows: number;
  excludedSwaps: number;
  evidence: { swapTxs: string[]; flowTxs: string[] };
}

/**
 * Balances at a past moment, replayed backward from the current ones. A token that was not held then is still listed,
 * with a zero balance and its price: a week needs the price of something sold out of by its end, or it is dropped.
 */
export function rebuildSnapshot(
  ts: number,
  current: Holding[],
  transfers: { ts: number; token: string; amount: number; direction: "in" | "out"; symbol?: string | null }[],
  priceAt: (token: string) => number | null,
): Snapshot {
  const bals = new Map<string, { balance: number; symbol?: string | null }>(current.map((h) => [normMint(h.token), { balance: h.balance, symbol: h.symbol }]));
  for (const t of transfers) {
    const token = normMint(t.token);
    const b = bals.get(token) ?? bals.set(token, { balance: 0, symbol: t.symbol }).get(token)!;
    if (t.ts > ts) b.balance -= t.direction === "in" ? t.amount : -t.amount;
  }
  return { ts, holdings: [...bals].map(([token, b]) => ({ token, symbol: b.symbol ?? null, balance: b.balance > 1e-9 ? b.balance : 0, priceUsd: priceAt(token) })) };
}

export const mergeSnapshot = (s: Snapshot) => {
  const m = new Map<string, { balance: number; price: number | null; symbol?: string | null }>();
  for (const h of s.holdings) {
    const t = normMint(h.token);
    const cur = m.get(t);
    // native SOL + wSOL collapse into one balance
    if (cur) {
      cur.balance += h.balance;
      cur.price = cur.price ?? h.priceUsd;
    } else m.set(t, { balance: h.balance, price: h.priceUsd, symbol: h.symbol });
  }
  return m;
};

export function computeWeek(input: WeekInput): WeekResult {
  const s0 = mergeSnapshot(input.start);
  const s1 = mergeSnapshot(input.end);
  const tokens = new Set([...s0.keys(), ...s1.keys()]);

  // A token is included only if every position of it can be priced at the points we need.
  const excluded = new Map<string, { symbol?: string | null; reason: string }>();
  for (const t of tokens) {
    const a = s0.get(t);
    const b = s1.get(t);
    const startHeld = (a?.balance ?? 0) > 0;
    const endHeld = (b?.balance ?? 0) > 0;
    const symbol = a?.symbol ?? b?.symbol;
    if (startHeld && a!.price == null) excluded.set(t, { symbol, reason: "no price at start of week" });
    else if (startHeld && b?.price == null) excluded.set(t, { symbol, reason: "no price at end of week" });
    else if (endHeld && b!.price == null) excluded.set(t, { symbol, reason: "no price at end of week" });
  }

  // a deposit or withdrawal with no price would otherwise read as a gain or a loss
  for (const f of input.flows) {
    const t = normMint(f.token);
    if (f.usd == null && !excluded.has(t) && (s0.has(t) || s1.has(t))) excluded.set(t, { symbol: (s0.get(t) ?? s1.get(t))?.symbol, reason: "no price when it moved" });
  }

  let v0 = 0;
  let v1 = 0;
  let hold = 0;
  for (const t of tokens) {
    if (excluded.has(t)) continue;
    const a = s0.get(t);
    const b = s1.get(t);
    if (a && a.price != null) v0 += a.balance * a.price;
    if (b && b.price != null) v1 += b.balance * b.price;
    if (a && a.balance > 0 && b && b.price != null) hold += a.balance * b.price;
  }

  let inflows = 0;
  let outflows = 0;
  // what H leaves out: price movement on tokens that arrived or left during the week, from that moment to the end
  let flowDrift = 0;
  let excludedFlows = 0;
  const flowTxs: string[] = [];
  for (const f of input.flows) {
    const t = normMint(f.token);
    if (f.usd == null || excluded.has(t)) {
      excludedFlows++;
      continue;
    }
    const sign = f.direction === "in" ? 1 : -1;
    if (sign > 0) inflows += f.usd;
    else outflows += f.usd;
    const endPrice = s1.get(t)?.price;
    if (endPrice != null) flowDrift += sign * (f.amount * endPrice - f.usd);
    flowTxs.push(f.tx);
  }

  let cost = 0;
  let excludedSwaps = 0;
  const swapTxs: string[] = [];
  for (const sw of input.swaps) {
    if (sw.inUsd == null || sw.outUsd == null) {
      excludedSwaps++;
      continue;
    }
    cost += sw.inUsd - sw.outUsd;
    swapTxs.push(sw.tx);
  }

  const net = inflows - outflows;
  const performance = v1 - v0 - net;
  // a token that was sent in and then fell is the market's doing, not a trade's: with no swaps, trading is zero
  const market = hold - v0 + flowDrift;
  const trading = performance - market;

  return {
    startValueUsd: v0,
    endValueUsd: v1,
    inflowsUsd: inflows,
    outflowsUsd: outflows,
    performanceUsd: performance,
    holdValueUsd: hold,
    marketEffectUsd: market,
    tradingEffectNetUsd: trading,
    executionCostUsd: cost,
    tradingEffectBeforeCostsUsd: trading + cost,
    identityGapUsd: market + trading - performance,
    unpriced: [...excluded].map(([token, v]) => ({ token, ...v })),
    excludedFlows,
    excludedSwaps,
    evidence: { swapTxs, flowTxs },
  };
}
