import { describe, expect, it } from "vitest";
import { collapseSwaps, TradeLeg } from "./wallet.ts";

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
