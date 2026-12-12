import { describe, expect, it } from "vitest";

import { changeSinceClose, solChangeSinceClose, dayStart, closesFromChart, priceAtMidnight } from "./prices.ts";
describe("closes from a market chart", () => {
  const today = dayStart(1_797_000_000), now = today + 3600;
  it("reads a midnight point as the close of the day before, and the last point as today", () => {
    const c = closesFromChart([[(today - 86400) * 1000, 10], [today * 1000, 11], [now * 1000, 12]], now);
    expect(priceAtMidnight(c, today)).toBe(11);
    expect(priceAtMidnight(c, today - 86400)).toBe(10);
    expect(c.get(today)).toBe(12);
  });
});
describe("change since yesterday's close", () => {
  const now = 1_797_000_000;
  const today = dayStart(now);
  it("compares the live price with the close of yesterday's candle", () => {
    const c = new Map([[today - 86400, 2], [today, 2.2]]);
    expect(changeSinceClose(c, now, 2.2)).toBeCloseTo(10, 6);
  });
  it("says nothing when the token did not trade yesterday or the live price is missing", () => {
    expect(changeSinceClose(new Map([[today - 3 * 86400, 2]]), now, 2.2)).toBeNull();
    expect(changeSinceClose(new Map([[today - 86400, 2]]), now, null)).toBeNull();
  });
  it("reads SOL from the 00:00 UTC point stamped today", () => {
    const hist = [{ ts: today - 86400, price: 90 }, { ts: today, price: 100 }, { ts: today, price: 110 }];
    expect(solChangeSinceClose(hist, now, 110)).toBeCloseTo(10, 6);
    expect(solChangeSinceClose(null, now, 110)).toBeNull();
  });
});
