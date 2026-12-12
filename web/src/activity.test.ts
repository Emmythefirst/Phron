import { describe, expect, it } from "vitest";
import { activityRows } from "./activity";
import type { Review } from "./types";

const t = Date.parse("2026-12-12T00:00:00Z") / 1000;
const review = {
  now: { holdings: [] },
  events: [
    { ts: t + 10, type: "rule_broken", rule: "maxTop10Pct", values: {}, evidenceTx: [] },
    { ts: t + 20, type: "rule_broken", rule: "maxExitCostPct", values: {}, evidenceTx: [] },
    { ts: t - 86400, type: "swap", symbol: "SOL", symbolOut: "WIF", values: { inUsd: 12.5 }, evidenceTx: ["tx1"] },
    { ts: t - 2 * 86400, type: "deposit", symbol: "USDC", values: { usd: 20 }, evidenceTx: ["tx2"] },
    { ts: t - 3 * 86400, type: "rule_back_within", rule: "minUsdcPct", values: {}, evidenceTx: [] },
  ],
} as unknown as Review;

describe("activityRows", () => {
  const rows = activityRows(review);
  it("merges the rules that broke on one day and keeps newest first", () => {
    expect(rows.map((r) => r.kind)).toEqual(["break", "trade", "money", "fixed"]);
    expect(rows[0].title).toBe("Top-10 holders and Exit cost broke");
    expect(rows[0].rule).toBeUndefined();
  });
  it("links a row about one rule to it, and carries the amount and transaction of a trade", () => {
    expect(rows[3].rule).toBe("minUsdcPct");
    expect(rows[1]).toMatchObject({ title: "Swapped SOL for WIF", tx: "tx1" });
    expect(rows[1].amount).toContain("12.50");
    expect(rows[2].amount?.startsWith("+")).toBe(true);
  });
});
