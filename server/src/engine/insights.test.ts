import { describe, expect, it } from "vitest";
import { observations, ruleHistories, ruleTransitionEvents, suggestSingleTokenLimits, dayStatus, withWeekAgo } from "./insights.ts";
import { PRESETS, RuleCheck } from "./rules.ts";
import { checkNumbers } from "./numberCheck.ts";

const chk = (rule: RuleCheck["rule"], status: RuleCheck["status"], value: number | null = null, token = "T"): RuleCheck => ({
  rule, ring: "allocation", status, value, limit: 20, token,
});

describe("insights", () => {
  it("worst status wins: breach > ok > unknown", () => {
    expect(dayStatus([chk("maxSingleTokenPct", "ok"), chk("maxSingleTokenPct", "breach")], "maxSingleTokenPct")).toBe("breach");
    expect(dayStatus([chk("maxSingleTokenPct", "unknown")], "maxSingleTokenPct")).toBe("unknown");
    expect(dayStatus([], "maxSingleTokenPct")).toBe("unknown");
  });

  it("gives a broken check its own token's figure from a week earlier", () => {
    const today = [chk("maxSingleTokenPct", "breach", 98, "A"), chk("maxSingleTokenPct", "breach", 40, "B")];
    const then = [chk("maxSingleTokenPct", "breach", 30, "B"), chk("maxSingleTokenPct", "ok", 14, "A")];
    expect(withWeekAgo(today, then).map((c) => c.weekAgo)).toEqual([14, 30]);
  });

  it("says nothing about a week ago when it cannot tell", () => {
    const none = (today: RuleCheck, then: RuleCheck[]) => expect(withWeekAgo([today], then)[0].weekAgo).toBeUndefined();
    none(chk("maxSingleTokenPct", "breach", 98), []); // not held then
    none(chk("maxTop10Pct", "breach", 97), [chk("maxTop10Pct", "unknown", null)]); // no saved data for that day
    none(chk("maxSingleTokenPct", "ok", 10), [chk("maxSingleTokenPct", "ok", 9)]); // only broken rules
    none(chk("minTokenAgeDays", "breach", 3), [chk("minTokenAgeDays", "breach", 1)]); // age only counts up
    none(chk("maxExitCostPct", "breach", 100), [chk("maxExitCostPct", "ok", 2)]); // no route today
    none(chk("maxExitCostPct", "breach", 9), [chk("maxExitCostPct", "breach", 100)]); // no route then
  });

  it("turns daily statuses into broken / back-within events", () => {
    const days = [[chk("maxSingleTokenPct", "ok")], [chk("maxSingleTokenPct", "breach")], [chk("maxSingleTokenPct", "breach")], [chk("maxSingleTokenPct", "ok")]];
    const h = ruleHistories(days, { ...PRESETS.balanced });
    const ev = ruleTransitionEvents(h.filter((x) => x.rule === "maxSingleTokenPct"), [10, 20, 30, 40]);
    expect(ev.map((e) => [e.type, e.ts])).toEqual([["rule_broken", 20], ["rule_back_within", 40]]);
  });

  it("limit suggestions count breach days per candidate and never pick one", () => {
    const s = suggestSingleTokenLimits([5, 15, 25, 60], 20);
    expect(s.candidates.find((c) => c.limitPct === 10)!.breachDays).toBe(3);
    expect(s.candidates.find((c) => c.limitPct === 50)!.breachDays).toBe(1);
    expect(s.candidates[0].ofDays).toBe(4);
  });

  it("observation text only uses numbers from its own values and avoids advice wording", () => {
    const obs = observations({
      rules: PRESETS.balanced,
      holdings: [{ token: "T", symbol: "WENX", kind: "other", paperUsd: 105.35, sharePct: 99.8, priceStaleDays: 728, exitStatus: "no_route", exitCostPct: null, top10Pct: 67.6 }],
      today: [chk("maxSingleTokenPct", "breach", 99.8)],
    });
    expect(obs[0].kind).toBe("no_route");
    for (const o of obs) {
      expect(checkNumbers(o.text, o.values).ok).toBe(true);
      expect(o.text).not.toMatch(/\b(safe|should|mistake)\b/i);
    }
    expect(obs.map((o) => o.kind)).toEqual(["no_route", "allocation", "stale_price"]);
  });

  it("says all kept when nothing is wrong", () => {
    expect(observations({ rules: PRESETS.balanced, holdings: [], today: [] })[0].kind).toBe("all_kept");
  });
});
