import { describe, expect, it } from "vitest";
import { evaluateDay, evaluateHabits, type Rules, type TokenFacts } from "./rules.ts";
import { USDC_MINT, USDT_MINT, type Snapshot, type Swap } from "./types.ts";
import { parseRules } from "../store.ts";

const SOL = "So11111111111111111111111111111111111111112";
const base: Rules = { maxSingleTokenPct: null, minUsdcPct: null, minTokenAgeDays: null, maxTop10Pct: null, maxExitCostPct: null };
const hold = (token: string, balance: number, priceUsd: number) => ({ token, balance, priceUsd });
const snap = (holdings: Snapshot["holdings"]): Snapshot => ({ ts: 1_800_000_000, holdings });
const find = (checks: ReturnType<typeof evaluateDay>, rule: string) => checks.filter((c) => c.rule === rule);

describe("stablecoin floor", () => {
  it("counts USDT as well as USDC", () => {
    const s = snap([hold(USDT_MINT, 100, 1), hold("TokenA", 900, 1)]);
    const c = find(evaluateDay(s, { ...base, minUsdcPct: 5 }), "minUsdcPct")[0];
    expect(c).toMatchObject({ status: "ok", value: 10 });
    const both = snap([hold(USDT_MINT, 30, 1), hold(USDC_MINT, 30, 1), hold("TokenA", 940, 1)]);
    expect(find(evaluateDay(both, { ...base, minUsdcPct: 5 }), "minUsdcPct")[0]).toMatchObject({ status: "ok", value: 6 });
  });
});

describe("holdings rules", () => {
  const s = snap([hold(USDC_MINT, 100, 1), hold("A", 300, 1), hold("B", 300, 1), hold("C", 299.5, 1), hold("Dust", 0.5, 1)]);
  it("maxTokenCount counts long-tail positions worth at least a dollar", () => {
    expect(find(evaluateDay(s, { ...base, maxTokenCount: 3 }), "maxTokenCount")[0]).toMatchObject({ status: "ok", value: 3 });
    expect(find(evaluateDay(s, { ...base, maxTokenCount: 2 }), "maxTokenCount")[0]).toMatchObject({ status: "breach", value: 3 });
  });
  it("maxLongTailPct is the combined share of every long-tail token", () => {
    const c = find(evaluateDay(s, { ...base, maxLongTailPct: 85 }), "maxLongTailPct")[0];
    expect(c.status).toBe("breach");
    expect(c.value).toBeGreaterThan(89);
    expect(find(evaluateDay(s, { ...base, maxLongTailPct: 95 }), "maxLongTailPct")[0].status).toBe("ok");
  });
  it("minSolReserve counts SOL, not dollars", () => {
    const w = snap([hold(SOL, 0.02, 150), hold("A", 100, 1)]);
    expect(find(evaluateDay(w, { ...base, minSolReserve: 0.05 }), "minSolReserve")[0]).toMatchObject({ status: "breach", value: 0.02 });
    expect(find(evaluateDay(w, { ...base, minSolReserve: 0.01 }), "minSolReserve")[0].status).toBe("ok");
  });
});

describe("token fact rules", () => {
  const s = snap([hold("A", 500, 1), hold("B", 500, 1)]);
  it("minLiquidityUsd is per token; missing liquidity is unknown, never a breach", () => {
    const facts: Record<string, TokenFacts> = { A: { liquidityUsd: 10_000 }, B: {} };
    const cs = find(evaluateDay(s, { ...base, minLiquidityUsd: 50_000 }, facts), "minLiquidityUsd");
    expect(cs.find((c) => c.token === "A")?.status).toBe("breach");
    expect(cs.find((c) => c.token === "B")?.status).toBe("unknown");
  });
  it("maxAuthorityPct is the share of the wallet in tokens the creator can still mint or freeze", () => {
    const facts: Record<string, TokenFacts> = { A: { authoritySet: true }, B: { authoritySet: false } };
    expect(find(evaluateDay(s, { ...base, maxAuthorityPct: 25 }, facts), "maxAuthorityPct")[0]).toMatchObject({ status: "breach", value: 50 });
    expect(find(evaluateDay(s, { ...base, maxAuthorityPct: 60 }, facts), "maxAuthorityPct")[0].status).toBe("ok");
    expect(find(evaluateDay(s, { ...base, maxAuthorityPct: 60 }, {}), "maxAuthorityPct")[0]).toMatchObject({ status: "unknown", value: null });
  });
});

describe("maxBuyAfterRisePct", () => {
  const T0 = 1_800_000_000 - (1_800_000_000 % 86400);
  const swap = (ts: number): Swap => ({ ts, tx: String(ts), tokenIn: USDC_MINT, amountIn: 1, tokenOut: "A", amountOut: 1, inUsd: 10, outUsd: 10 });
  const rules: Rules = { ...base, maxBuyAfterRisePct: 50 };
  const start = T0 - 40 * 86400;
  it("breaks when a buy follows a bigger rise, and keeps otherwise", () => {
    expect(evaluateHabits([swap(T0 - 100)], rules, T0, start, () => 80)[0]).toMatchObject({ status: "breach", value: 80 });
    expect(evaluateHabits([swap(T0 - 100)], rules, T0, start, () => 20)[0]).toMatchObject({ status: "ok", value: 20 });
  });
  it("buys it cannot measure are left out, and a quiet day keeps the rule", () => {
    expect(evaluateHabits([swap(T0 - 100)], rules, T0, start, () => null)[0]).toMatchObject({ status: "ok", value: 0 });
    expect(evaluateHabits([], rules, T0, start, () => 999)[0]).toMatchObject({ status: "ok", value: 0 });
  });
  it("is unknown when the window reaches back past the history", () => {
    expect(evaluateHabits([], rules, T0, T0 - 3600, () => 1)[0].status).toBe("unknown");
  });
});

describe("parseRules for the optional rules", () => {
  const core = { maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5 };
  it("accepts sane values and leaves absent keys absent", () => {
    expect(parseRules({ ...core, maxTokenCount: 8, minSolReserve: 0.05, minLiquidityUsd: 50000, maxAuthorityPct: 25, maxLongTailPct: 60, maxBuyAfterRisePct: 50 }))
      .toMatchObject({ maxTokenCount: 8, minSolReserve: 0.05, minLiquidityUsd: 50000, maxAuthorityPct: 25, maxLongTailPct: 60, maxBuyAfterRisePct: 50 });
    expect(parseRules(core)).toEqual(core);
  });
  it("rejects fractional counts, negatives and out-of-range values", () => {
    expect(parseRules({ ...core, maxTokenCount: 2.5 })).toBeNull();
    expect(parseRules({ ...core, maxTokenCount: -1 })).toBeNull();
    expect(parseRules({ ...core, maxLongTailPct: 101 })).toBeNull();
    expect(parseRules({ ...core, minSolReserve: "1" })).toBeNull();
    expect(parseRules({ ...core, minLiquidityUsd: 2_000_000_000 })).toBeNull();
  });
});
