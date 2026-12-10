import { beforeAll, describe, expect, it } from "vitest";
import nacl from "tweetnacl";
import bs58 from "bs58";
import { readSession, signInMessage, signSession } from "./auth.ts";
import { parseRules } from "./store.ts";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret";
});

describe("sessions", () => {
  it("round-trips and rejects tampering and expiry", () => {
    const t = signSession("WalletAddr1");
    expect(readSession(t)).toBe("WalletAddr1");
    expect(readSession(t.slice(0, -2) + "xx")).toBeNull();
    expect(readSession(signSession("WalletAddr1", Date.now() - 8 * 24 * 3600 * 1000))).toBeNull();
    expect(readSession("garbage")).toBeNull();
  });
});

describe("sign-in message", () => {
  it("a real ed25519 signature over the message verifies; another wallet's does not", () => {
    const kp = nacl.sign.keyPair();
    const addr = bs58.encode(kp.publicKey);
    const msg = new TextEncoder().encode(signInMessage(addr, "abc", "2026-12-10T00:00:00Z"));
    const sig = nacl.sign.detached(msg, kp.secretKey);
    expect(nacl.sign.detached.verify(msg, sig, kp.publicKey)).toBe(true);
    const other = nacl.sign.keyPair();
    expect(nacl.sign.detached.verify(msg, sig, other.publicKey)).toBe(false);
  });
});

describe("parseRules", () => {
  const ok = { maxSingleTokenPct: 20, minUsdcPct: null, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5 };
  it("accepts valid rules incl. null (rule off)", () => expect(parseRules(ok)).toEqual(ok));
  it("rejects out-of-range, missing or non-numeric values", () => {
    expect(parseRules({ ...ok, maxSingleTokenPct: 150 })).toBeNull();
    expect(parseRules({ ...ok, maxTop10Pct: "50" })).toBeNull();
    expect(parseRules({ ...ok, minUsdcPct: undefined })).toBeNull();
    expect(parseRules(null)).toBeNull();
  });
});
