import { describe, expect, it } from "vitest";
import { flowsLine, headline, topMovers } from "./money";
import type { Week } from "./types";

const week = (inflowsUsd: number, outflowsUsd: number) => ({ startTs: 1796515200, endTs: 1797120000, result: { startValueUsd: 80.75, endValueUsd: 1391.91, inflowsUsd, outflowsUsd } }) as unknown as Week;
const rows = (...v: number[]) => v.map((n, i) => ({ token: `t${i}`, symbol: `T${i}`, imageUrl: null, usd: n, how: "price" as const }));

describe("the week's money in words", () => {
  it("says which way the holdings went", () => {
    expect(headline(-17.64)).toBe("Your holdings lost $17.64 this week.");
    expect(headline(3)).toBe("Your holdings gained $3.00 this week.");
    expect(headline(0.001)).toBe("Your holdings did not move this week.");
    expect(headline(-0.01)).toBe("Your holdings barely moved this week.");
  });
  it("keeps deposits apart from the result", () => {
    expect(flowsLine(week(1706.15, 377.35), true)).toContain("You added $1,706.15 and took out $377.35, which is not counted");
    expect(flowsLine(week(0, 0), true)).not.toContain("added");
  });
  it("folds the small movers into one figure without losing any", () => {
    const m = topMovers(rows(-50, 40, -30, 20, 10, -5), 3);
    expect(m.shown).toHaveLength(3);
    expect(m.restCount).toBe(3);
    expect(m.restUsd).toBeCloseTo(25);
    expect(topMovers(rows(1, 2, 3, 4), 3).restCount).toBe(0); // never "1 other" where the token itself fits
  });
});
