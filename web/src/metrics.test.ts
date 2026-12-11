import { describe, expect, it } from "vitest";
import { dayLabelTs, dayState, exitSummary, streaks, weekCompare, windowTally } from "./metrics";
import type { DayStatus, Review, RuleKey } from "./types";

const mk = (days: Record<string, DayStatus[]>, holdings: any[] = []): Review => {
  const n = Object.values(days)[0].length;
  return {
    dayTs: Array.from({ length: n }, (_, i) => 1_700_000_000 + i * 86400),
    ruleHistories: Object.entries(days).map(([rule, d]) => ({ rule: rule as RuleKey, days: d, breachDays: 0, evaluatedDays: 0 })),
    now: { totalUsd: 0, holdings, unpriced: [] },
  } as unknown as Review;
};
const ok = (n: number): DayStatus[] => Array(n).fill("ok");

describe("streaks", () => {
  it("counts clean days back from the chosen day and finds the best run", () => {
    const d: DayStatus[] = [...ok(5), "breach", ...ok(3)];
    const r = mk({ maxSingleTokenPct: d });
    expect(streaks(r, 8)).toEqual({ current: 3, best: 5 });
    expect(streaks(r, 5).current).toBe(0);
    expect(streaks(r, 4).current).toBe(5);
  });
  it("a day with no data ends a run instead of extending it", () => {
    const r = mk({ maxSingleTokenPct: ["ok", "ok", "unknown", "ok", "ok"] });
    expect(streaks(r, 4)).toEqual({ current: 2, best: 2 });
  });
  it("one broken rule makes the whole day broken", () => {
    const r = mk({ maxSingleTokenPct: ok(3), minUsdcPct: ["ok", "breach", "ok"] });
    expect(dayState(r, 1)).toBe("breach");
    expect(streaks(r, 2).current).toBe(1);
  });
});

describe("windows", () => {
  it("tallies three rings over seven days and ignores unknown days", () => {
    const r = mk({ maxSingleTokenPct: Array(7).fill("breach"), minTokenAgeDays: ok(7), maxExitCostPct: [...Array(6).fill("unknown"), "breach"] });
    expect(windowTally(r, 6)).toEqual({ kept: 7, known: 15 });
  });
  it("compares with the week before only when one exists", () => {
    const a: DayStatus[] = [...Array(7).fill("breach"), ...ok(7)];
    expect(weekCompare(mk({ maxSingleTokenPct: a }), 13).prev).toEqual({ kept: 0, known: 7 });
    expect(weekCompare(mk({ maxSingleTokenPct: ok(10) }), 9).prev).toBeNull();
  });
});

describe("exitSummary", () => {
  const h = (o: any) => ({ priceUsd: 1, exits: [], ...o });
  it("values stables and SOL at paper, quotes at quote, no route at zero", () => {
    const r = mk({ maxSingleTokenPct: ok(2) }, [
      h({ kind: "stable", paperUsd: 100 }),
      h({ kind: "sol", paperUsd: 50 }),
      h({ kind: "other", paperUsd: 200, exits: [{ status: "ok", fraction: 1, outUsdc: 180, costPct: 10, priceImpactPct: 10 }] }),
      h({ kind: "other", paperUsd: 30, exits: [{ status: "no_route", fraction: 1 }] }),
      h({ kind: "other", paperUsd: 5 }),
    ]);
    expect(exitSummary(r)).toEqual({ paper: 385, exit: 335, noRoute: 1, noRouteUsd: 30, unchecked: 1 });
  });
});

describe("dayLabelTs", () => {
  it("labels saved midnight checks with the day they close, and the last entry with today", () => {
    const r = mk({ maxSingleTokenPct: ok(3) });
    // dayTs are 1_700_000_000 + i days; the last one is "now"
    expect(dayLabelTs(r, 0)).toBe(r.dayTs[0] - 86400);
    expect(dayLabelTs(r, 1)).toBe(r.dayTs[1] - 86400);
    expect(dayLabelTs(r, 2)).toBe(r.dayTs[2]);
  });
});
