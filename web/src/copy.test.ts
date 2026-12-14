import { describe, expect, it } from "vitest";
import { groupLooks, needsALook, stableFloor, staleSummary, weekAgoText } from "./copy";
import type { Review } from "./types";

const hold = (token: string, symbol: string, paperUsd: number, noRoute: boolean) => ({
  token, symbol, kind: "other", paperUsd, exits: [{ fraction: 1, status: noRoute ? "no_route" : "ok" }],
});
const review = (): Review => ({
  now: { holdings: [hold("a", "AAA", 10, true), hold("b", "BBB", 20, true), hold("c", "CCC", 5, false), hold("d", "DDD", 3, false)], unpriced: [] },
  today: [
    { rule: "maxExitCostPct", ring: "exitReady", token: "a", status: "breach", value: 0, limit: 5 },
    { rule: "maxExitCostPct", ring: "exitReady", token: "b", status: "breach", value: 0, limit: 5 },
    { rule: "maxExitCostPct", ring: "exitReady", token: "c", status: "breach", value: 9, limit: 5 },
    { rule: "maxTop10Pct", ring: "exposure", token: "a", status: "breach", value: 97, limit: 50 },
    { rule: "maxSingleTokenPct", ring: "allocation", token: "d", status: "breach", value: 60, limit: 20 },
    { rule: "minUsdcPct", ring: "allocation", status: "breach", value: 0.1, limit: 5 },
  ],
  observations: [
    { kind: "stale_price", token: "a", symbol: "AAA", values: { staleDays: 120, paperUsd: 10 }, text: "" },
    { kind: "stale_price", token: "b", symbol: "BBB", values: { staleDays: 90, paperUsd: 20 }, text: "" },
    { kind: "allocation", token: "d", values: {}, text: "" },
  ],
}) as unknown as Review;

describe("groupLooks", () => {
  const groups = groupLooks(needsALook(review()));
  it("folds tokens that broke the same rule in the same way into one line", () => {
    const g = groups.find((x) => x.title.includes("no sell route"))!;
    expect(g.title).toBe("2 tokens have no sell route");
    expect(g.items.map((i) => i.name).sort()).toEqual(["AAA", "BBB"]);
  });
  it("keeps a high exit cost apart from a missing route", () => {
    const g = groups.find((x) => x.items[0].token === "c")!;
    expect(g.items).toHaveLength(1);
    expect(g.title).toContain("exit cost");
  });
  it("leaves a single token and a wallet-wide rule as plain rows", () => {
    expect(groups.filter((x) => x.items.length === 1).length).toBe(4);
  });
  it("loses no issue: every breach is still reachable", () => {
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(6);
  });
});

describe("weekAgoText", () => {
  const c = (rule: string, value: number, weekAgo?: number) => ({ rule, ring: "allocation", status: "breach", value, weekAgo, limit: 20 }) as unknown as Parameters<typeof weekAgoText>[0];
  it("writes the older figure in the rule's own unit", () => {
    expect(weekAgoText(c("maxSingleTokenPct", 98.6, 99.4))).toBe("A week ago it was 99.4%.");
    expect(weekAgoText(c("maxSwapsPerWeek", 12, 3))).toBe("A week ago it was 3 swaps.");
  });
  it("says so when the figure has not visibly moved, and nothing when it is unknown", () => {
    expect(weekAgoText(c("maxSingleTokenPct", 98.61, 98.59))).toBe("It was the same a week ago.");
    expect(weekAgoText(c("maxSingleTokenPct", 98.6))).toBeNull();
  });
});

describe("staleSummary", () => {
  it("adds up the dormant tokens, biggest first", () => {
    const s = staleSummary(review());
    expect(s.n).toBe(2);
    expect(s.totalUsd).toBe(30);
    expect(s.rows[0].name).toBe("BBB");
  });
});

describe("stableFloor", () => {
  const stable = (token: string, paperUsd: number) => ({ token, kind: "stable", paperUsd, priceUsd: 1, sharePct: paperUsd });
  const with_ = (holdings: object[], value: number, status: string) =>
    ({ now: { holdings }, today: [{ rule: "minUsdcPct", ring: "allocation", status, value, limit: 5 }] }) as unknown as Review;

  it("counts every stablecoin together, so two halves of the floor keep it", () => {
    expect(stableFloor(with_([stable("usdc", 3), stable("usdt", 3)], 6, "ok"))).toEqual({ share: 6, floor: 5, kept: true, together: true });
  });
  it("says so when the floor is broken, and nothing when the rule is off", () => {
    expect(stableFloor(with_([stable("usdc", 1)], 1, "breach"))).toMatchObject({ kept: false, together: false });
    expect(stableFloor({ now: { holdings: [] }, today: [] } as unknown as Review)).toBeNull();
  });
});

