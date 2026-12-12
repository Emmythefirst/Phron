import { describe, expect, it } from "vitest";
import { weeklySummary } from "./weekly.ts";
import { weeklyEmail } from "./email.ts";
import type { BreakView, Review } from "./review.ts";

const DAY = 86400;
const from = Date.parse("2026-12-07T00:00:00Z") / 1000;
const brk = (o: Partial<BreakView>): BreakView => ({ rule: "maxSingleTokenPct", token: "a", symbol: "AAA", ts: from + 3 * DAY, untilTs: from + 4 * DAY, open: true, cause: "trade", alsoTraded: true, txs: [], ...o });
const review = (breaks: BreakView[], over = 2): Review => ({
  rings: { kept: 6, total: 21, rings: { allocation: { keptDays: 0, totalDays: 7, unknownDays: 0 }, exposure: { keptDays: 6, totalDays: 7, unknownDays: 0 }, exitReady: { keptDays: 0, totalDays: 7, unknownDays: 6 } } },
  weeks: [{ startTs: from, result: { performanceUsd: -749.21, inflowsUsd: 1871, outflowsUsd: 0 }, movers: { rows: [{ symbol: "GTA6", usd: -283.67, how: "bought" }, { symbol: "A-very-long-token-name", usd: 12, how: "price" }] } }],
  breaks,
  // two tokens break the same rule, plus one other rule
  today: [...Array.from({ length: over }, () => ({ rule: "maxTop10Pct", status: "breach" })), { rule: "minUsdcPct", status: "breach" }],
  now: { totalUsd: 1234.5 },
}) as unknown as Review;

describe("weeklySummary", () => {
  it("leads with the money, then rule-days that could be checked and why each new break began", () => {
    const s = weeklySummary(review([brk({}), brk({ ts: from - 20 * DAY }), brk({ cause: "before" })]));
    expect(s.headline).toBe("Your holdings lost $749.21 this week.");
    expect(s.moved).toEqual(["GTA6: -$283.67, bought this week.", "A-very-long-toke: +$12.00, price moved."]);
    expect(s.started).toEqual(["Biggest single token, AAA (Dec 10): your trade did this."]);
    expect(s.worth).toBe("Your wallet is worth $1,234.50. You added $1,871.00, which is not counted as gain or loss.");
    expect(s.rules).toBe("You kept 6 of 15 rule-days. 2 of your rules are broken today.");
  });
  it("lists four at most and counts the rest", () => {
    const s = weeklySummary(review(Array.from({ length: 6 }, () => brk({ cause: "price", alsoTraded: false }))));
    expect(s.started).toHaveLength(4);
    expect(s.more).toBe(2);
  });
});

describe("weeklyEmail", () => {
  it("carries the same words, escaped, with a link back", () => {
    const s = weeklySummary(review([brk({ symbol: "<b>" })]));
    const m = weeklyEmail(s, "https://example.test", "WALLET");
    expect(m.subject).toBe("Phron: your holdings were down this week");
    expect(m.text).toContain(s.started[0]);
    expect(m.text).toContain("https://example.test/?wallet=WALLET");
    expect(m.html).toContain("&lt;b&gt;");
    expect(m.html).not.toContain("<b>");
  });
});
