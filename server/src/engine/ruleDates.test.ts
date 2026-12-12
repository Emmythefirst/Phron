import { describe, expect, it } from "vitest";
import { factsFromSaved, planSave, rulesOn } from "./ruleDates.ts";
import { PRESETS, Rules } from "./rules.ts";

const base = PRESETS.balanced;
const with_ = (o: Partial<Rules>): Rules => ({ ...base, ...o });

describe("planSave", () => {
  it("applies the first rules at once", () => {
    expect(planSave(null, base)).toEqual({ today: base, tomorrow: null });
  });
  it("applies a tighter limit at once", () => {
    const next = with_({ maxSingleTokenPct: 10, minUsdcPct: 10 });
    expect(planSave(base, next)).toEqual({ today: next, tomorrow: null });
  });
  it("holds a looser limit until tomorrow, and takes the tighter part of the same save now", () => {
    const next = with_({ maxSingleTokenPct: 50, maxTop10Pct: 40 });
    const p = planSave(base, next);
    expect(p.today.maxSingleTokenPct).toBe(20);
    expect(p.today.maxTop10Pct).toBe(40);
    expect(p.tomorrow).toEqual(next);
  });
  it("treats switching a rule off, or lowering an 'at least' rule, as looser", () => {
    expect(planSave(base, with_({ maxExitCostPct: null })).today.maxExitCostPct).toBe(5);
    expect(planSave(base, with_({ minUsdcPct: 1 })).today.minUsdcPct).toBe(5);
  });
  it("treats switching an optional rule on as tighter", () => {
    expect(planSave(base, with_({ maxSwapsPerWeek: 3 })).today.maxSwapsPerWeek).toBe(3);
  });
});

describe("rulesOn", () => {
  const a = with_({ maxSingleTokenPct: 10 }), b = with_({ maxSingleTokenPct: 50 });
  const versions = [{ from: "2026-12-05", rules: a }, { from: "2026-12-10", rules: b }];
  it("uses the set in force on that day, and the first set for days before it", () => {
    expect(rulesOn(versions, "2026-12-01", base)).toBe(a);
    expect(rulesOn(versions, "2026-12-09", base)).toBe(a);
    expect(rulesOn(versions, "2026-12-10", base)).toBe(b);
  });
  it("falls back when nothing was ever saved", () => {
    expect(rulesOn([], "2026-12-01", base)).toBe(base);
  });
});

describe("factsFromSaved", () => {
  it("keeps what was observed and drops the old verdict", () => {
    const f = factsFromSaved([
      { rule: "maxTop10Pct", ring: "exposure", token: "AAA", status: "breach", value: 70, limit: 50 },
      { rule: "maxExitCostPct", ring: "exitReady", token: "AAA", status: "ok", value: 2, limit: 5 },
      { rule: "maxSwapsPerWeek", ring: "habits", status: "ok", value: 1, limit: 5 },
    ]);
    expect(f.facts).toEqual({ AAA: { top10Pct: 70, exitCostPct: 2 } });
    expect(f.authorityShare).toBeNull();
  });
});
