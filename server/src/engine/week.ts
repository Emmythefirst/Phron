import { Flow, Snapshot, Swap, normMint } from "./types.ts";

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
  marketEffectUsd: number; // H - V0
  tradingEffectNetUsd: number; // V1 - netFlows - H
  executionCostUsd: number; // sum(inUsd - outUsd) over priced swaps
  tradingEffectBeforeCostsUsd: number; // net + costs
  identityGapUsd: number; // market + trading(net) - performance; must be ~0
  unpriced: { token: string; symbol?: string | null; reason: string }[];
  excludedFlows: number;
  excludedSwaps: number;
  evidence: { swapTxs: string[]; flowTxs: string[] };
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
  let excludedFlows = 0;
  const flowTxs: string[] = [];
  for (const f of input.flows) {
    const t = normMint(f.token);
    if (f.usd == null || excluded.has(t)) {
      excludedFlows++;
      continue;
    }
    if (f.direction === "in") inflows += f.usd;
    else outflows += f.usd;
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
  const market = hold - v0;
  const trading = v1 - net - hold;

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
