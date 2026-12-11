import { describe, expect, it } from "vitest";
import { decodeRules, encodeRules } from "./ruleShare";
import type { Rules } from "./types";

const rules: Rules = { maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: null, maxSwapsPerWeek: 5, maxTradeUsd: null };
const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

describe("rule sharing", () => {
  it("round-trips a rule set exactly, with off rules staying off", () => {
    expect(decodeRules(encodeRules(rules))).toEqual({ ...rules, maxExitCostPct: null, maxTradeUsd: null });
  });
  it("the link is short and url-safe", () => {
    const s = encodeRules(rules);
    expect(s.length).toBeLessThan(300);
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
  });
  it("rejects junk, out-of-range values, unknown keys and fractional swaps", () => {
    expect(decodeRules(null)).toBeNull();
    expect(decodeRules("")).toBeNull();
    expect(decodeRules("not base64 !!")).toBeNull();
    expect(decodeRules(enc({ maxSingleTokenPct: 500 }))).toBeNull();
    expect(decodeRules(enc({ maxSingleTokenPct: -1 }))).toBeNull();
    expect(decodeRules(enc({ maxSingleTokenPct: "20" }))).toBeNull();
    expect(decodeRules(enc({ maxSingleTokenPct: 20, evil: 1 }))).toBeNull();
    expect(decodeRules(enc({ maxSwapsPerWeek: 2.5 }))).toBeNull();
    expect(decodeRules(enc([1, 2, 3]))).toBeNull();
  });
  it("rejects a set with every rule off, and a huge link", () => {
    expect(decodeRules(enc({ maxSingleTokenPct: null }))).toBeNull();
    expect(decodeRules("A".repeat(601))).toBeNull();
  });
  it("accepts a partial set and treats missing rules as off", () => {
    expect(decodeRules(enc({ maxSingleTokenPct: 15 }))).toMatchObject({ maxSingleTokenPct: 15, minUsdcPct: null, maxSwapsPerWeek: null });
  });
});
