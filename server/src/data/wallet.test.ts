import { describe, expect, it } from "vitest";
import { collapseSwaps, swapsFrom, withoutWraps, wrappedSolAccount, isWrapAccount, ParsedInstructions, TradeLeg, Transfer } from "./wallet.ts";

const SOL = "So11111111111111111111111111111111111111112";
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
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
  const priceAt = () => null;

  it("reports what the wallet paid when the trade list names only the second hop of a route", () => {
    // 50 USDC -> SOL -> X, listed as SOL -> X; 0.95 of the USDC is the app's fee, plus a little SOL in tips
    const legs = [leg({ fromAmount: 0.82, toAmount: 1000, fromPriceUsd: 57, toPriceUsd: 0.0468 })];
    const moves = [move("out", USDC_MINT, 0.95), move("out", USDC_MINT, 49.05), move("in", SOL, 0.82), move("out", SOL, 0.8207), move("in", "X", 1000)];
    const [s] = swapsFrom(legs, moves, priceAt);
    expect(s).toMatchObject({ tokenIn: USDC_MINT, tokenOut: "X", amountOut: 1000 });
    expect(s.amountIn).toBeCloseTo(50);
    expect(s.inUsd).toBeCloseTo(50);
    expect(s.outUsd).toBeCloseTo(46.8);
  });

  it("keeps the trade list when the transfers do not show both sides", () => {
    const [s] = swapsFrom([leg({})], [move("in", "X", 100)], priceAt);
    expect(s).toMatchObject({ tokenIn: SOL, tokenOut: "X", amountIn: 1, inUsd: 60 });
  });

  it("does not call a price move a swap cost when one side has no price at the fill", () => {
    // 661 USDC for X, and the only price for X is that evening's close, far lower
    const [s] = swapsFrom([leg({ fromToken: USDC_MINT, toToken: SOL, fromAmount: 658, toAmount: 11, fromPriceUsd: 1, toPriceUsd: 57 })],
      [move("out", USDC_MINT, 661), move("in", "X", 1000)], (t) => (t === "X" ? 0.15 : null));
    expect(s.inUsd).toBeCloseTo(661);
    expect(s.outUsd).toBeCloseTo(661);
  });
});

describe("withoutWraps", () => {
  const NATIVE = "11111111111111111111111111111111";
  const OWN = "EbMJn-the-wallet's-wrapped-SOL-account";
  const row = (direction: "in" | "out", token: string, amount: number, other = "someone", tx = "buy") => ({ tx, direction, token, amount, other });

  it("counts SOL once when it was wrapped to be spent (rows as CoinGecko gave them for a real buy)", () => {
    const rows = [row("out", NATIVE, 0.000006), row("out", SOL, 0.0008075), row("in", "WIF", 47.882299), row("out", SOL, 0.0941925), row("out", NATIVE, 0.095, OWN)];
    const spent = withoutWraps(rows, (_, a) => a === OWN).filter((r) => r.direction === "out").reduce((n, r) => n + r.amount, 0);
    expect(spent).toBeCloseTo(0.095006, 9);
  });

  it("never drops SOL sent to anyone else, even in the same amount as the wrapped SOL", () => {
    const rows = [row("out", NATIVE, 1, "a-friend"), row("out", SOL, 1, "a-pool")];
    expect(withoutWraps(rows, (_, a) => a === OWN)).toHaveLength(2);
  });

  it("works out the wallet's own wrapped-SOL account (checked against a real transaction)", async () => {
    expect((await wrappedSolAccount("6RLAFxADqA74R1JKBp4Nc1sJEZuyPLCpTT9JRvpaWAWE")).startsWith("EbMJn")).toBe(true);
  });
});

describe("isWrapAccount", () => {
  const tx = (...parsed: object[]) => ({ transaction: { message: { instructions: [] } }, meta: { innerInstructions: [{ instructions: parsed.map((p) => ({ parsed: p })) }] } }) as ParsedInstructions;

  it("recognises a throwaway account set up for the wallet, or closed back to it", () => {
    expect(isWrapAccount(tx({ type: "initializeAccount3", info: { account: "TEMP", owner: "ME", mint: SOL } }), "TEMP", "ME")).toBe(true);
    expect(isWrapAccount(tx({ type: "closeAccount", info: { account: "TEMP", destination: "ME", owner: "ME" } }), "TEMP", "ME")).toBe(true);
  });

  it("does not take a friend's wallet, or someone else's account, for one", () => {
    expect(isWrapAccount(tx({ type: "transfer", info: { source: "ME", destination: "FRIEND", lamports: 1 } }), "FRIEND", "ME")).toBe(false);
    expect(isWrapAccount(tx({ type: "initializeAccount3", info: { account: "TEMP", owner: "THEM", mint: SOL } }), "TEMP", "ME")).toBe(false);
    expect(isWrapAccount(tx({ type: "initializeAccount3", info: { account: "TEMP", owner: "ME", mint: "OTHER" } }), "TEMP", "ME")).toBe(false);
  });
});

