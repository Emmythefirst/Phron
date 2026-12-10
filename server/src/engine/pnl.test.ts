import { describe, expect, it } from "vitest";
import { splitWeekPnl } from "./pnl.ts";
import { computeWeek } from "./week.ts";
import { USDC_MINT, SOL_MINT, Snapshot } from "./types.ts";

const TOK = "TokenAAAA";

describe("splitWeekPnl", () => {
  it("sell above the start price locks in a gain; the remainder stays on paper", () => {
    const start: Snapshot = { ts: 0, holdings: [{ token: TOK, balance: 1000, priceUsd: 1 }, { token: USDC_MINT, balance: 0, priceUsd: 1 }] };
    // sold 500 TOK at $1.2 for 600 USDC; TOK ends at $1.5
    const end: Snapshot = { ts: 7, holdings: [{ token: TOK, balance: 500, priceUsd: 1.5 }, { token: USDC_MINT, balance: 600, priceUsd: 1 }] };
    const swaps = [{ ts: 2, tx: "s", tokenIn: TOK, amountIn: 500, tokenOut: USDC_MINT, amountOut: 600, inUsd: 600, outUsd: 600 }];
    const p = splitWeekPnl({ start, end, flows: [], swaps });
    expect(p.lockedInUsd).toBeCloseTo(100); // 600 - 500 x 1
    expect(p.onPaperUsd).toBeCloseTo(250); // 500 x (1.5 - 1)
  });

  it("locked in + on paper = performance + execution cost", () => {
    const start: Snapshot = {
      ts: 0,
      holdings: [{ token: SOL_MINT, balance: 10, priceUsd: 100 }, { token: TOK, balance: 1000, priceUsd: 1 }, { token: USDC_MINT, balance: 500, priceUsd: 1 }],
    };
    const end: Snapshot = {
      ts: 7,
      holdings: [{ token: SOL_MINT, balance: 9, priceUsd: 110 }, { token: TOK, balance: 1400, priceUsd: 0.9 }, { token: USDC_MINT, balance: 600, priceUsd: 1 }],
    };
    const input = {
      start, end,
      flows: [{ ts: 1, tx: "f", token: USDC_MINT, amount: 100, usd: 100, direction: "in" as const }],
      swaps: [{ ts: 2, tx: "s", tokenIn: SOL_MINT, amountIn: 1, tokenOut: TOK, amountOut: 400, inUsd: 104, outUsd: 100 }],
    };
    const w = computeWeek(input);
    const p = splitWeekPnl(input);
    expect(p.totalBeforeCostsUsd).toBeCloseTo(w.performanceUsd + w.executionCostUsd, 9);
  });

  it("nothing sold means nothing locked in", () => {
    const s: Snapshot = { ts: 0, holdings: [{ token: TOK, balance: 10, priceUsd: 1 }] };
    const e: Snapshot = { ts: 7, holdings: [{ token: TOK, balance: 10, priceUsd: 2 }] };
    const p = splitWeekPnl({ start: s, end: e, flows: [], swaps: [] });
    expect(p.lockedInUsd).toBe(0);
    expect(p.onPaperUsd).toBeCloseTo(10);
  });
});
