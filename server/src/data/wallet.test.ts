import { describe, expect, it } from "vitest";
import { collapseSwaps, swapsFrom, TradeLeg, Transfer } from "./wallet.ts";

const SOL = "So11111111111111111111111111111111111111112";
const leg = (o: Partial<TradeLeg>): TradeLeg => ({
  ts: 100, tx: "tx1", fromToken: SOL, toToken: "X", fromAmount: 1, toAmount: 100, fromPriceUsd: 60, toPriceUsd: 0.6, ...o,
});

describe("collapseSwaps", () => {
  it("single leg becomes one swap with USD on both sides", () => {
    const [s] = collapseSwaps([leg({})]);
    expect(s).toMatchObject({ tokenIn: SOL, tokenOut: "X", amountIn: 1, amountOut: 100, inUsd: 60, outUsd: 60 });
  });

  it("multi-hop legs cancel through the intermediate token", () => {
    // A -> SOL -> B in one tx: SOL nets to zero
    const swaps = collapseSwaps([
      leg({ fromToken: "A", toToken: SOL, fromAmount: 1000, toAmount: 2, fromPriceUsd: 0.12, toPriceUsd: 60 }),
      leg({ fromToken: SOL, toToken: "B", fromAmount: 2, toAmount: 50, fromPriceUsd: 60, toPriceUsd: 2.38 }),
    ]);
    expect(swaps).toHaveLength(1);
    expect(swaps[0]).toMatchObject({ tokenIn: "A", tokenOut: "B", amountIn: 1000, amountOut: 50 });
    expect(swaps[0].inUsd).toBeCloseTo(120);
    expect(swaps[0].outUsd).toBeCloseTo(119);
  });

  it("missing price on either side gives null USD, never a guess", () => {
    const [s] = collapseSwaps([leg({ toPriceUsd: null })]);
    expect(s.outUsd).toBeNull();
    expect(s.inUsd).toBe(60);
  });
});

describe("swapsFrom", () => {
  const move = (direction: "in" | "out", token: string, amount: number): Transfer => ({ ts: 100, tx: "tx1", direction, token, amount });
  const prices: Record<string, number> = { USDC: 1 };
  const priceAt = (t: string) => prices[t] ?? null;

  it("reports what the wallet paid when the trade list names only the second hop of a route", () => {
    // 50 USDC -> SOL -> X, listed as SOL -> X; 0.95 of the USDC is the app's fee, plus a little SOL in tips
    const legs = [leg({ fromAmount: 0.82, toAmount: 1000, fromPriceUsd: 57, toPriceUsd: 0.0468 })];
    const moves = [move("out", "USDC", 0.95), move("out", "USDC", 49.05), move("in", SOL, 0.82), move("out", SOL, 0.8207), move("in", "X", 1000)];
    const [s] = swapsFrom(legs, moves, priceAt);
    expect(s).toMatchObject({ tokenIn: "USDC", tokenOut: "X", amountOut: 1000 });
    expect(s.amountIn).toBeCloseTo(50);
    expect(s.inUsd).toBeCloseTo(50);
    expect(s.outUsd).toBeCloseTo(46.8);
  });

  it("keeps the trade list when the transfers do not show both sides", () => {
    const [s] = swapsFrom([leg({})], [move("in", "X", 100)], priceAt);
    expect(s).toMatchObject({ tokenIn: SOL, tokenOut: "X", amountIn: 1, inUsd: 60 });
  });
});

