import { describe, expect, it } from "vitest";
import { headroom, riseElsewhereToBreak, riseToBreak } from "./headroom";
import { breaksInWeek, causeSentence, causeShort, openBreak } from "./breaks";
import type { Break, Review } from "./types";

describe("riseToBreak", () => {
  it("accounts for the total growing with the token", () => {
    const r = riseToBreak(0.182, 0.2)!;
    expect(r).toBeCloseTo(0.1236, 3);
    expect((0.182 * (1 + r)) / (1 + 0.182 * r)).toBeCloseTo(0.2, 10);
  });
  it("has no answer at 100%, when already over, or when nothing is held", () => {
    expect(riseToBreak(0.5, 1)).toBeNull();
    expect(riseToBreak(0.3, 0.2)).toBeNull();
    expect(riseToBreak(0, 0.2)).toBeNull();
  });
  it("works the other way round for a stablecoin floor", () => {
    const r = riseElsewhereToBreak(0.065, 0.05)!;
    expect(0.065 / (0.065 + 0.935 * (1 + r))).toBeCloseTo(0.05, 10);
  });
});

const review = (today: any[]): Review => ({ now: { holdings: [{ token: "a", symbol: "AAA" }] }, today }) as unknown as Review;

describe("headroom", () => {
  it("lists kept rules closest first, marks the near ones and skips the far ones and broken ones", () => {
    const rows = headroom(review([
      { rule: "maxSingleTokenPct", token: "a", status: "ok", value: 18.2, limit: 20 },
      { rule: "maxTop10Pct", token: "a", status: "ok", value: 30, limit: 50 },
      { rule: "maxExitCostPct", token: "a", status: "ok", value: 0.5, limit: 5 },
      { rule: "minUsdcPct", status: "breach", value: 1, limit: 5 },
    ]));
    expect(rows.map((x) => [x.rule, x.near])).toEqual([["maxSingleTokenPct", true], ["maxTop10Pct", false]]);
    expect(rows[0].detail).toBe("A 12% rise in AAA would break it, with everything else flat.");
  });
});

describe("break wording", () => {
  const base = 1_700_000_000, DAY = 86400;
  const b = (o: Partial<Break>): Break => ({ rule: "maxSingleTokenPct", token: "a", symbol: "AAA", ts: base + 3 * DAY, untilTs: base + 5 * DAY, open: true, cause: "trade", alsoTraded: true, txs: [], ...o });
  const r = {
    dayTs: Array.from({ length: 20 }, (_, i) => base + i * DAY),
    weeks: [{ startTs: base, endTs: base + 7 * DAY }, { startTs: base + 7 * DAY, endTs: base + 14 * DAY }],
    breaks: [b({ ts: base + 16 * DAY }), b({ ts: base + 3 * DAY, open: false }), b({ ts: base + DAY, cause: "before", open: false })],
  } as unknown as Review;
  it("says plainly whether it was the price or the person", () => {
    expect(causeSentence(b({ cause: "price", alsoTraded: false }))).toBe("The price did this. Holding still would have broken it too.");
    expect(causeSentence(b({ cause: "trade" }))).toContain("Your trade did this");
    expect(causeShort(r, b({ cause: "price" }))).toContain("from a price move");
  });
  it("finds the running break and the ones that started in a week", () => {
    expect(openBreak(r, "maxSingleTokenPct", "a")?.ts).toBe(base + 16 * DAY);
    expect(breaksInWeek(r, 0).map((x) => x.ts)).toEqual([base + 3 * DAY]);
    expect(breaksInWeek(r, 1).map((x) => x.ts)).toEqual([base + 16 * DAY]);
  });
});

import { recurringBreak } from "./breaks";
describe("recurringBreak", () => {
  const b = (ts: number, cause: any, rule = "maxSingleTokenPct", token = "a") => ({ rule, token, ts, cause }) as unknown as Break;
  const run = (breaks: Break[]) => recurringBreak({ breaks } as unknown as Review);
  it("says nothing until a rule has broken on two separate days", () => {
    expect(run([b(1, "trade")])).toBeNull();
    expect(run([b(1, "trade", "maxSingleTokenPct", "a"), b(1, "trade", "maxSingleTokenPct", "b")])).toBeNull();
    expect(run([b(1, "before"), b(2, "trade")])).toBeNull();
  });
  it("names the cause only when most of those days share it", () => {
    expect(run([b(1, "trade"), b(2, "trade")])).toEqual({ rule: "maxSingleTokenPct", times: 2, how: "every time from your trades" });
    expect(run([b(1, "trade"), b(2, "trade"), b(3, "price")])?.how).toBe("usually from your trades");
    expect(run([b(1, "trade"), b(2, "price")])?.how).toBeNull();
  });
});
