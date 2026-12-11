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

import { anchorAndWeakest, reflection, ruleRates, ruleStreaks, weekdayPattern, weeklyTrend } from "./metrics";
describe("insights", () => {
  it("weekly trend is oldest first and skips weeks without a full window", () => {
    const r = mk({ maxSingleTokenPct: [...Array(7).fill("breach"), ...ok(7), ...ok(7)] });
    const t = weeklyTrend(r, 4);
    expect(t.map((x) => x.pct)).toEqual([0, 100, 100]);
  });
  it("reflection says dip, better, same, or first week", () => {
    const dip = mk({ maxSingleTokenPct: [...ok(7), ...Array(7).fill("breach")] });
    expect(reflection(dip).title).toMatch(/dip/);
    const better = mk({ maxSingleTokenPct: [...Array(7).fill("breach"), ...ok(7)] });
    expect(reflection(better).title).toMatch(/better/);
    expect(reflection(mk({ maxSingleTokenPct: ok(14) })).title).toMatch(/same/);
    expect(reflection(mk({ maxSingleTokenPct: ok(7) })).title).toMatch(/first/);
  });
  it("weekday pattern needs clean days and a difference before naming a best day", () => {
    const allBroken = mk({ maxSingleTokenPct: Array(30).fill("breach") });
    expect(weekdayPattern(allBroken).best).toBeNull();
    expect(weekdayPattern(allBroken).anyClean).toBe(false);
    const mixed = mk({ maxSingleTokenPct: Array.from({ length: 28 }, (_, i) => (i % 7 === 0 ? "ok" : "breach")) as DayStatus[] });
    const p = weekdayPattern(mixed);
    expect(p.best).not.toBeNull();
    expect(p.bestName).toBeTruthy();
  });
  it("finds an anchor and a weakest rule only when they differ", () => {
    const r = mk({ maxSingleTokenPct: Array(10).fill("breach"), minTokenAgeDays: ok(10) });
    r.rules = { maxSingleTokenPct: 20, minTokenAgeDays: 7 } as any;
    expect(ruleRates(r).map((x) => x.pct)).toEqual([0, 100]);
    const aw = anchorAndWeakest(r);
    expect(aw.anchor?.rule).toBe("minTokenAgeDays");
    expect(aw.weakest?.rule).toBe("maxSingleTokenPct");
    const same = mk({ maxSingleTokenPct: ok(10), minTokenAgeDays: ok(10) });
    same.rules = { maxSingleTokenPct: 20, minTokenAgeDays: 7 } as any;
    expect(anchorAndWeakest(same).anchor).toBeNull();
  });
  it("per-rule streaks", () => {
    const r = mk({ minUsdcPct: ["ok", "ok", "breach", "ok", "ok", "ok"] });
    expect(ruleStreaks(r, "minUsdcPct")).toEqual({ current: 3, best: 3, kept: 5, broken: 1, checked: 6 });
  });
});

import { weekEndIndex } from "./metrics";
describe("weekEndIndex", () => {
  const base = 1_700_000_000;
  const r = {
    dayTs: Array.from({ length: 20 }, (_, i) => base + i * 86400),
    weeks: [{ startTs: base + 3 * 86400, endTs: base + 10 * 86400 }, { startTs: base + 10 * 86400, endTs: base + 17 * 86400 }],
  } as unknown as Review;
  it("the newest week runs to today so it agrees with Home", () => {
    expect(weekEndIndex(r, 1)).toBe(19);
  });
  it("an older week ends at the midnight that closes it", () => {
    expect(weekEndIndex(r, 0)).toBe(10);
  });
});

import { isSmall, todayMove } from "./metrics";
describe("todayMove", () => {
  const h = (paperUsd: number, changePct: number | null, kind = "other") => ({ paperUsd, priceUsd: 1, changePct, kind });
  const rv = (hs: any[]) => ({ now: { holdings: hs } }) as unknown as Review;
  it("adds up the dollar move of the tokens that have one, with stablecoins flat", () => {
    const m = todayMove(rv([h(110, 10), h(100, 0, "stable")]))!;
    expect(m.usd).toBeCloseTo(10, 6);
    expect(m.pct).toBeCloseTo(10 / 200 * 100, 6);
  });
  it("returns null when most of the wallet has no move to go on", () => {
    expect(todayMove(rv([h(100, null), h(10, 5)]))).toBeNull();
  });
});
describe("isSmall", () => {
  it("hides dust but never SOL, stablecoins or a token over the limit", () => {
    expect(isSmall({ paperUsd: 0.4, kind: "other", sharePct: 0.1 }, 20)).toBe(true);
    expect(isSmall({ paperUsd: 0.4, kind: "sol", sharePct: 0.1 }, 20)).toBe(false);
    expect(isSmall({ paperUsd: 0.4, kind: "other", sharePct: 50 }, 20)).toBe(false);
    expect(isSmall({ paperUsd: 5, kind: "other", sharePct: 1 }, 20)).toBe(false);
  });
});
