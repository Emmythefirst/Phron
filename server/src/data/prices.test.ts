import { describe, expect, it } from "vitest";

import { changeSinceClose, solChangeSinceClose, dayStart } from "./prices.ts";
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
