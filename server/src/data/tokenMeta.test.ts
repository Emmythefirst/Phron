import { describe, expect, it } from "vitest";
import { safeImageUrl } from "./tokenMeta.ts";
import { sparkline, dayStart, type DailyCloses } from "./prices.ts";

describe("safeImageUrl", () => {
  it("accepts CoinGecko image hosts over https", () => {
    expect(safeImageUrl("https://coin-images.coingecko.com/coins/images/6319/large/USDC.png?1769615602")).toContain("coin-images.coingecko.com");
    expect(safeImageUrl("https://assets.geckoterminal.com/abc123")).toBe("https://assets.geckoterminal.com/abc123");
  });
  it("rejects other hosts, plain http, lookalikes and junk", () => {
    expect(safeImageUrl("https://evil.example/logo.png")).toBeNull();
    expect(safeImageUrl("http://assets.geckoterminal.com/abc")).toBeNull();
    expect(safeImageUrl("https://assets.geckoterminal.com.evil.example/abc")).toBeNull();
    expect(safeImageUrl("https://ipfs.io/ipfs/Qm123")).toBeNull();
    expect(safeImageUrl("javascript:alert(1)")).toBeNull();
    expect(safeImageUrl(undefined)).toBeNull();
    expect(safeImageUrl("")).toBeNull();
  });
});

describe("sparkline", () => {
  const NOW = 1_800_000_000;
  const DAY = 86400;
  const series = (n: number, f: (i: number) => number): DailyCloses => {
    const m: DailyCloses = new Map();
    for (let i = 0; i < n; i++) m.set(dayStart(NOW) - (n - 1 - i) * DAY, f(i));
    return m;
  };
  it("returns the last 14 closes, oldest first", () => {
    const out = sparkline(series(30, (i) => 1 + i), NOW)!;
    expect(out).toHaveLength(14);
    expect(out[0]).toBeLessThan(out[13]);
    expect(out[13]).toBe(30);
  });
  it("is null for a flat line, a stale price or too little history", () => {
    expect(sparkline(series(30, () => 5), NOW)).toBeNull();
    const stale: DailyCloses = new Map([[dayStart(NOW) - 30 * DAY, 1], [dayStart(NOW) - 29 * DAY, 2], [dayStart(NOW) - 28 * DAY, 3], [dayStart(NOW) - 27 * DAY, 2], [dayStart(NOW) - 26 * DAY, 4]]);
    expect(sparkline(stale, NOW)).toBeNull();
    expect(sparkline(series(3, (i) => i + 1), NOW)).toBeNull();
    expect(sparkline(new Map(), NOW)).toBeNull();
  });
});
