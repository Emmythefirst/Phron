import { describe, expect, it } from "vitest";
import { initials, price } from "./format";

describe("price", () => {
  it("shows ordinary prices with cents", () => {
    expect(price(182.4)).toBe("$182.40");
    expect(price(1234.5678)).toBe("$1,234.57");
    expect(price(3)).toBe("$3.00");
  });
  it("keeps four significant digits for small prices", () => {
    expect(price(0.0731)).toBe("$0.07310");
    expect(price(0.00001234)).toBe("$0.00001234");
    expect(price(0.000000008123)).toBe("$0.000000008123");
  });
  it("is n/a for missing or non-positive values", () => {
    expect(price(null)).toBe("n/a");
    expect(price(0)).toBe("n/a");
    expect(price(NaN)).toBe("n/a");
  });
});

describe("initials", () => {
  const addr = "6RLAFxADqA74R1JKBp4Nc1sJEZuyPLCpTT9JRvpaWAWE";
  it("uses the first two letters of a single name, or the first letters of two words", () => {
    expect(initials("Emmy", addr)).toBe("EM");
    expect(initials("e", addr)).toBe("E");
    expect(initials("Jo Dane", addr)).toBe("JD");
    expect(initials("  main   wallet  ", addr)).toBe("MW");
  });
  it("falls back to the first two characters of the address", () => {
    expect(initials(undefined, addr)).toBe("6R");
    expect(initials("", addr)).toBe("6R");
    expect(initials("   ", addr)).toBe("6R");
  });
  it("skips leading symbols and handles emoji and non-Latin names", () => {
    expect(initials("@trader", addr)).toBe("TR");
    expect(initials("日本語", addr)).toBe("日本");
  });
});
