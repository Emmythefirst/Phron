import { describe, expect, it, vi } from "vitest";

const cgGet = vi.fn();
vi.mock("./client.ts", () => ({ cgGet }));
const { nearestPrice, priceAtMoment } = await import("./prices.ts");
const { SOL_MINT } = await import("../engine/types.ts");

const TS = 1797254135; // 13:15:35 UTC

describe("price at the minute money moved", () => {
  it("takes the chart point closest to that time", () => {
    expect(nearestPrice([[(TS - 3600) * 1000, 56], [(TS - 35) * 1000, 57.19], [(TS + 900) * 1000, 57.5]], TS)).toBe(57.19);
    expect(nearestPrice([], TS)).toBeNull();
  });
  it("reads SOL from its market chart and asks once", async () => {
    cgGet.mockResolvedValue({ prices: [[(TS - 35) * 1000, 57.19]] });
    expect(await priceAtMoment(SOL_MINT, TS)).toBe(57.19);
    expect(await priceAtMoment(SOL_MINT, TS + 5)).toBe(57.19);
    expect(cgGet).toHaveBeenCalledTimes(1);
  });
  it("reads other tokens from the minute candle at that time", async () => {
    cgGet.mockReset().mockResolvedValue({ data: { attributes: { ohlcv_list: [[TS - 35, 1, 3, 1, 2, 10]] } } });
    expect(await priceAtMoment("SomeMint", TS)).toBe(2);
    expect(cgGet.mock.calls[0]).toEqual(["/onchain/networks/solana/tokens/SomeMint/ohlcv/minute", expect.objectContaining({ before_timestamp: TS + 1, limit: 1 })]);
  });
  it("gives null when the price cannot be had, so the day's price is used", async () => {
    cgGet.mockReset().mockRejectedValue(new Error("no pool"));
    expect(await priceAtMoment("OtherMint", TS)).toBeNull();
  });
});
