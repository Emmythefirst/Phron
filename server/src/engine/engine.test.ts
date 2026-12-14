import { describe, expect, it } from "vitest";
import { computeWeek, rebuildSnapshot } from "./week.ts";
import { PRESETS, evaluateDay, summariseRings } from "./rules.ts";
import { checkNumbers } from "./numberCheck.ts";
import { NATIVE_SOL, SOL_MINT, USDC_MINT, Snapshot } from "./types.ts";

const TOK = "TokenAAAA";
const DEAD = "DeadTokenX";

describe("computeWeek", () => {
  // Start: 10 SOL @ $100 ($1000), 500 USDC, 1000 TOK @ $1 ($1000). V0 = 2500
  const start: Snapshot = {
    ts: 0,
    holdings: [
      { token: NATIVE_SOL, balance: 10, priceUsd: 100 },
      { token: USDC_MINT, balance: 500, priceUsd: 1 },
      { token: TOK, balance: 1000, priceUsd: 1 },
    ],
  };

  it("pure market move, no activity: all performance is market effect", () => {
    const end: Snapshot = {
      ts: 7,
      holdings: [
        { token: SOL_MINT, balance: 10, priceUsd: 110 },
        { token: USDC_MINT, balance: 500, priceUsd: 1 },
        { token: TOK, balance: 1000, priceUsd: 0.8 },
      ],
    };
    const r = computeWeek({ start, end, flows: [], swaps: [] });
    expect(r.startValueUsd).toBeCloseTo(2500);
    expect(r.endValueUsd).toBeCloseTo(1100 + 500 + 800);
    expect(r.performanceUsd).toBeCloseTo(-100);
    expect(r.marketEffectUsd).toBeCloseTo(-100);
    expect(r.tradingEffectNetUsd).toBeCloseTo(0);
    expect(r.identityGapUsd).toBeCloseTo(0);
  });

  it("deposit is a flow, not a gain", () => {
    const end: Snapshot = {
      ts: 7,
      holdings: [
        { token: SOL_MINT, balance: 10, priceUsd: 100 },
        { token: USDC_MINT, balance: 1500, priceUsd: 1 }, // +1000 USDC deposited
        { token: TOK, balance: 1000, priceUsd: 1 },
      ],
    };
    const r = computeWeek({
      start, end, swaps: [],
      flows: [{ ts: 3, tx: "dep", token: USDC_MINT, amount: 1000, usd: 1000, direction: "in" }],
    });
    expect(r.performanceUsd).toBeCloseTo(0);
    expect(r.marketEffectUsd).toBeCloseTo(0);
    expect(r.tradingEffectNetUsd).toBeCloseTo(0);
  });

  it("a swap that sold TOK before a drop shows up as a positive trading effect", () => {
    // sold 1000 TOK at $1 for 1000 USDC (cost: 10 USD slippage). TOK then falls to $0.5.
    const end: Snapshot = {
      ts: 7,
      holdings: [
        { token: SOL_MINT, balance: 10, priceUsd: 100 },
        { token: USDC_MINT, balance: 1490, priceUsd: 1 },
        { token: TOK, balance: 0, priceUsd: 0.5 },
      ],
    };
    const r = computeWeek({
      start, end, flows: [],
      swaps: [{ ts: 2, tx: "s1", tokenIn: TOK, amountIn: 1000, tokenOut: USDC_MINT, amountOut: 990, inUsd: 1000, outUsd: 990 }],
    });
    expect(r.holdValueUsd).toBeCloseTo(1000 + 500 + 500); // hold what you started with
    expect(r.marketEffectUsd).toBeCloseTo(-500);
    expect(r.performanceUsd).toBeCloseTo(-10);
    expect(r.tradingEffectNetUsd).toBeCloseTo(490);
    expect(r.executionCostUsd).toBeCloseTo(10);
    expect(r.tradingEffectBeforeCostsUsd).toBeCloseTo(500);
    expect(r.identityGapUsd).toBeCloseTo(0);
  });

  it("unpriceable tokens are excluded and listed, never guessed", () => {
    const s: Snapshot = { ts: 0, holdings: [...start.holdings, { token: DEAD, balance: 5000, priceUsd: null, symbol: "DEAD" }] };
    const e: Snapshot = { ts: 7, holdings: [...start.holdings, { token: DEAD, balance: 5000, priceUsd: null, symbol: "DEAD" }] };
    const r = computeWeek({ start: s, end: e, flows: [], swaps: [] });
    expect(r.startValueUsd).toBeCloseTo(2500);
    expect(r.unpriced).toEqual([{ token: DEAD, symbol: "DEAD", reason: "no price at start of week" }]);
  });

  it("identity holds on a mixed week", () => {
    const end: Snapshot = {
      ts: 7,
      holdings: [
        { token: SOL_MINT, balance: 8, priceUsd: 120 },
        { token: USDC_MINT, balance: 700, priceUsd: 1 },
        { token: TOK, balance: 1300, priceUsd: 0.9 },
        { token: "NewTok", balance: 50, priceUsd: 4 },
      ],
    };
    const r = computeWeek({
      start, end,
      flows: [
        { ts: 1, tx: "a", token: SOL_MINT, amount: 1, usd: 105, direction: "out" },
        { ts: 4, tx: "b", token: USDC_MINT, amount: 100, usd: 100, direction: "in" },
      ],
      swaps: [{ ts: 2, tx: "s", tokenIn: SOL_MINT, amountIn: 1, tokenOut: "NewTok", amountOut: 50, inUsd: 102, outUsd: 98 }],
    });
    expect(Math.abs(r.identityGapUsd)).toBeLessThan(1e-9);
  });
});

describe("rules and rings", () => {
  const snap: Snapshot = {
    ts: 0,
    holdings: [
      { token: SOL_MINT, balance: 5, priceUsd: 100 }, // 500
      { token: USDC_MINT, balance: 100, priceUsd: 1 }, // 100
      { token: TOK, balance: 400, priceUsd: 1 }, // 400 -> 40% of 1000
    ],
  };
  it("flags a long-tail token above the single-token limit, excludes SOL and stables", () => {
    const c = evaluateDay(snap, PRESETS.balanced, { [TOK]: { ageDays: 3, top10Pct: 30, exitCostPct: 2 } });
    const alloc = c.find((x) => x.rule === "maxSingleTokenPct")!;
    expect(alloc.status).toBe("breach");
    expect(alloc.value).toBeCloseTo(40);
    expect(c.filter((x) => x.rule === "maxSingleTokenPct")).toHaveLength(1); // SOL/USDC not checked
    expect(c.find((x) => x.rule === "minUsdcPct")!.status).toBe("ok"); // 10% >= 5%
    expect(c.find((x) => x.rule === "minTokenAgeDays")!.status).toBe("breach"); // 3 < 7
  });
  it("missing facts are unknown, not breaches", () => {
    const c = evaluateDay(snap, PRESETS.balanced, {});
    expect(c.find((x) => x.rule === "maxExitCostPct")!.status).toBe("unknown");
  });
  it("summarises ring-days: doing nothing keeps a day green", () => {
    const smaller: Snapshot = { ts: 0, holdings: snap.holdings.map((h) => (h.token === TOK ? { ...h, balance: 300 } : h)) }; // 33% of wallet
    const ok = evaluateDay(smaller, PRESETS.bold, { [TOK]: { ageDays: 30, top10Pct: 20, exitCostPct: 1 } });
    const bad = evaluateDay(snap, PRESETS.balanced, { [TOK]: { ageDays: 30, top10Pct: 20, exitCostPct: 1 } });
    const s = summariseRings([ok, ok, bad]);
    expect(s.rings.allocation.keptDays).toBe(2);
    expect(s.rings.exposure.keptDays).toBe(3);
    expect(s.total).toBe(9);
    expect(s.kept).toBe(2 + 3 + 3);
  });
});

describe("narration number post-check", () => {
  const input = { performanceUsd: -10.234, marketEffectUsd: -500, share: "40.0", days: 7 };
  it("accepts numbers present in the input, with rounding and sign", () => {
    expect(checkNumbers("Your wallet moved $10.23 over 7 days; the market took $500.", input).ok).toBe(true);
    expect(checkNumbers("The token was 40% of your wallet.", input).ok).toBe(true);
  });
  it("rejects invented numbers", () => {
    const r = checkNumbers("You gained $1,250 this week.", input);
    expect(r.ok).toBe(false);
    expect(r.unknown).toEqual(["$1,250"]);
  });
});

describe("a token sold out of during the week", () => {
  // held 2 USDC, deposited 1000, spent it all on X: there is no USDC left at the end
  const current = [{ token: "X", balance: 500, priceUsd: 2 }];
  const transfers = [
    { ts: 2, token: USDC_MINT, amount: 1000, direction: "in" as const },
    { ts: 3, token: USDC_MINT, amount: 1002, direction: "out" as const },
    { ts: 3, token: "X", amount: 500, direction: "in" as const },
  ];
  const price = (t: string) => (t === USDC_MINT ? 1 : 2);
  const start = rebuildSnapshot(1, current, transfers, price);
  const end = rebuildSnapshot(4, current, transfers, price);

  it("stays in the week, so its deposit is not counted as a gain", () => {
    const w = computeWeek({
      start, end,
      flows: [{ ts: 2, tx: "d", token: USDC_MINT, amount: 1000, usd: 1000, direction: "in" }],
      swaps: [{ ts: 3, tx: "s", tokenIn: USDC_MINT, amountIn: 1002, tokenOut: "X", amountOut: 500, inUsd: 1002, outUsd: 1000 }],
    });
    expect(w.unpriced).toEqual([]);
    expect(w.startValueUsd).toBeCloseTo(2);
    expect(w.inflowsUsd).toBeCloseTo(1000);
    expect(w.performanceUsd).toBeCloseTo(-2);
  });
});

describe("tokens sent in or out during the week", () => {
  const snap = (ts: number, balance: number, priceUsd: number) => ({ ts, holdings: [{ token: "X", balance, priceUsd }] });

  it("counts their price movement as the market, never as a trade", () => {
    // received 100 at $1, did nothing, price ended at $0.60
    const w = computeWeek({ start: snap(0, 0, 1), end: snap(7, 100, 0.6), flows: [{ ts: 2, tx: "in", token: "X", amount: 100, usd: 100, direction: "in" }], swaps: [] });
    expect(w.performanceUsd).toBeCloseTo(-40);
    expect(w.marketEffectUsd).toBeCloseTo(-40);
    expect(w.tradingEffectNetUsd).toBeCloseTo(0);
  });

  it("does not blame a trade for what happened to a token after it was sent away", () => {
    // held 100 at $1, sent 50 away at $1, then the price doubled
    const w = computeWeek({ start: snap(0, 100, 1), end: snap(7, 50, 2), flows: [{ ts: 2, tx: "out", token: "X", amount: 50, usd: 50, direction: "out" }], swaps: [] });
    expect(w.performanceUsd).toBeCloseTo(50);
    expect(w.marketEffectUsd).toBeCloseTo(50);
    expect(w.tradingEffectNetUsd).toBeCloseTo(0);
  });
});

