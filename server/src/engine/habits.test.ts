import { describe, expect, it } from "vitest";
import { evaluateHabits, summariseRings, type RuleCheck, type Rules } from "./rules.ts";
import type { Swap } from "./types.ts";
import { parseRules } from "../store.ts";

const DAY = 86400;
const T0 = 1_800_000_000 - (1_800_000_000 % DAY); // a UTC midnight
const base: Rules = { maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5 };
const swap = (ts: number, inUsd: number | null, outUsd: number | null = null): Swap => ({ ts, tx: String(ts), tokenIn: "A", amountIn: 1, tokenOut: "B", amountOut: 1, inUsd, outUsd });

describe("maxSwapsPerWeek", () => {
  const rules: Rules = { ...base, maxSwapsPerWeek: 3 };
  const history = T0 - 40 * DAY;
  it("counts swaps in the 7 days up to the day, and breaks only above the cap", () => {
    const swaps = [1, 2, 3].map((i) => swap(T0 - i * DAY, 10));
    expect(evaluateHabits(swaps, rules, T0, history)[0]).toMatchObject({ status: "ok", value: 3 });
    expect(evaluateHabits([...swaps, swap(T0 - 4 * DAY, 10)], rules, T0, history)[0]).toMatchObject({ status: "breach", value: 4 });
  });
  it("a swap older than seven days no longer counts", () => {
    expect(evaluateHabits([swap(T0 - 8 * DAY, 10)], rules, T0, history)[0]).toMatchObject({ status: "ok", value: 0 });
  });
  it("is unknown when the window reaches back past the history we have", () => {
    expect(evaluateHabits([], rules, T0, T0 - 3 * DAY)[0]).toMatchObject({ status: "unknown", value: null });
  });
  it("is off when absent or null", () => {
    expect(evaluateHabits([swap(T0 - DAY, 1)], base, T0, history)).toEqual([]);
    expect(evaluateHabits([swap(T0 - DAY, 1)], { ...base, maxSwapsPerWeek: null }, T0, history)).toEqual([]);
  });
});

describe("maxTradeUsd", () => {
  const rules: Rules = { ...base, maxTradeUsd: 100 };
  const history = T0 - 40 * DAY;
  it("uses the largest swap in the last 24 hours; a quiet day keeps the rule", () => {
    expect(evaluateHabits([], rules, T0, history)[0]).toMatchObject({ status: "ok", value: 0 });
    expect(evaluateHabits([swap(T0 - 3600, 80), swap(T0 - 7200, 90)], rules, T0, history)[0]).toMatchObject({ status: "ok", value: 90 });
    expect(evaluateHabits([swap(T0 - 3600, 80), swap(T0 - 7200, 150)], rules, T0, history)[0]).toMatchObject({ status: "breach", value: 150 });
  });
  it("falls back to the out side, and is unknown when no swap has a dollar value", () => {
    expect(evaluateHabits([swap(T0 - 100, null, 120)], rules, T0, history)[0]).toMatchObject({ status: "breach", value: 120 });
    expect(evaluateHabits([swap(T0 - 100, null, null)], rules, T0, history)[0]).toMatchObject({ status: "unknown" });
  });
  it("yesterday's big trade does not break today", () => {
    expect(evaluateHabits([swap(T0 - DAY - 10, 500)], rules, T0, history)[0]).toMatchObject({ status: "ok", value: 0 });
  });
});

describe("habits ring", () => {
  const chk = (ring: RuleCheck["ring"], status: RuleCheck["status"]): RuleCheck => ({ rule: ring === "habits" ? "maxSwapsPerWeek" : "maxSingleTokenPct", ring, status, value: 1, limit: 1 });
  it("only exists while a habit rule is on, and adds to the totals", () => {
    const without = summariseRings([[chk("allocation", "ok")], [chk("allocation", "ok")]]);
    expect(without.rings.habits).toBeUndefined();
    const withH = summariseRings([[chk("allocation", "ok"), chk("habits", "ok")], [chk("allocation", "ok"), chk("habits", "breach")]]);
    expect(withH.rings.habits).toEqual({ keptDays: 1, totalDays: 2, unknownDays: 0 });
    expect(withH.total).toBe(without.total + 2);
  });
});

describe("parseRules habits", () => {
  it("accepts the five core rules alone (older clients) without inventing habit keys", () => {
    expect(parseRules(base)).toEqual(base);
    expect(parseRules({ ...base, maxSwapsPerWeek: null })).toMatchObject({ maxSwapsPerWeek: null });
  });
  it("accepts sane habit values and rejects nonsense", () => {
    expect(parseRules({ ...base, maxSwapsPerWeek: 5, maxTradeUsd: 250 })).toMatchObject({ maxSwapsPerWeek: 5, maxTradeUsd: 250 });
    expect(parseRules({ ...base, maxSwapsPerWeek: 2.5 })).toBeNull();
    expect(parseRules({ ...base, maxSwapsPerWeek: -1 })).toBeNull();
    expect(parseRules({ ...base, maxSwapsPerWeek: 9999 })).toBeNull();
    expect(parseRules({ ...base, maxTradeUsd: -5 })).toBeNull();
    expect(parseRules({ ...base, maxTradeUsd: "100" })).toBeNull();
  });
});
