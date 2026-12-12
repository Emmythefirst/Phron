import { describe, expect, it } from "vitest";
import { breakRuns, causeOfBreak, Move } from "./cause.ts";
import { PRESETS, Rules, RuleCheck } from "./rules.ts";
import { Snapshot, USDC_MINT } from "./types.ts";

const rules: Rules = { ...PRESETS.balanced, maxSingleTokenPct: 20, minUsdcPct: null, minTokenAgeDays: null, maxTop10Pct: null, maxExitCostPct: null };
const snap = (a: number, aPrice: number, usdc = 80): Snapshot => ({
  ts: 0,
  holdings: [{ token: "AAA", balance: a, priceUsd: aPrice }, { token: USDC_MINT, balance: usdc, priceUsd: 1 }],
});
const run = (before: Snapshot, after: Snapshot, moves: Move[] = []) =>
  causeOfBreak({ before, after, moves, rules, facts: {}, priceAt: () => null }, "maxSingleTokenPct", "AAA");

describe("causeOfBreak", () => {
  it("says price when holding still would have broken it", () => {
    // 15 of 95 before; the price doubles: 30 of 110
    expect(run(snap(15, 1), snap(15, 2))).toEqual({ cause: "price", alsoTraded: false });
  });
  it("says price, and notes the trade, when the price alone was enough and more was bought too", () => {
    const moves: Move[] = [{ token: "AAA", delta: 5, swap: true, tx: "t" }, { token: USDC_MINT, delta: -10, swap: true, tx: "t" }];
    expect(run(snap(15, 1), snap(20, 2, 70), moves)).toEqual({ cause: "price", alsoTraded: true });
  });
  it("says trade when a swap did it at an unchanged price", () => {
    const moves: Move[] = [{ token: "AAA", delta: 20, swap: true, tx: "t" }, { token: USDC_MINT, delta: -20, swap: true, tx: "t" }];
    expect(run(snap(15, 1), snap(35, 1, 60), moves)).toEqual({ cause: "trade", alsoTraded: true });
  });
  it("says transfer when tokens arrived from outside", () => {
    expect(run(snap(15, 1), snap(75, 1), [{ token: "AAA", delta: 60, swap: false, tx: "d" }])).toEqual({ cause: "transfer", alsoTraded: false });
  });
  it("says mixed when neither a swap nor a transfer is enough on its own", () => {
    const moves: Move[] = [
      { token: "AAA", delta: 4, swap: true, tx: "t" }, { token: USDC_MINT, delta: -4, swap: true, tx: "t" },
      { token: "AAA", delta: 4, swap: false, tx: "d" },
    ];
    expect(run(snap(15, 1), snap(23, 1, 76), moves)).toEqual({ cause: "mixed", alsoTraded: true });
  });
  it("says rule when the wallet as it was already broke the new limit", () => {
    // 30 of 110 both times: only a tighter limit can have turned this from kept to broken
    expect(run(snap(30, 1), snap(30, 1))).toEqual({ cause: "rule", alsoTraded: false });
  });
  it("gives no answer when the replay does not break the rule", () => {
    expect(run(snap(15, 1), snap(15, 1))).toBeNull();
  });
});

describe("breakRuns", () => {
  const c = (status: RuleCheck["status"]): RuleCheck[] => [{ rule: "maxSingleTokenPct", ring: "allocation", token: "AAA", status, value: 1, limit: 20 }];
  it("finds where each run of broken days starts and whether it is still going", () => {
    expect(breakRuns([c("ok"), c("breach"), c("breach"), c("ok"), c("breach")])).toEqual([
      { rule: "maxSingleTokenPct", token: "AAA", start: 1, end: 2, open: false },
      { rule: "maxSingleTokenPct", token: "AAA", start: 4, end: 4, open: true },
    ]);
  });
  it("counts a token that was not held before as a new run, and skips one that follows an unknown day", () => {
    expect(breakRuns([[], c("breach")]).map((b) => b.start)).toEqual([1]);
    expect(breakRuns([c("unknown"), c("breach")])).toEqual([]);
  });
});
