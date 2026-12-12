import { describe, expect, it } from "vitest";
import { VersionedTransaction } from "@solana/web3.js";
import { MEMO_PROGRAM, ParsedTx, buildCommit, checkCommit, memoText, rulesHash } from "./commit.ts";
import { PRESETS } from "./engine/rules.ts";

const WALLET = "2rtb3MR17RVAzfegYiq4XE1RAJaSpAdeMUfftkAMD7EE";

describe("rulesHash", () => {
  it("does not depend on key order or on rules that are off", () => {
    const a = rulesHash({ ...PRESETS.balanced, maxSwapsPerWeek: null });
    const b = rulesHash(Object.fromEntries(Object.entries(PRESETS.balanced).reverse()) as any);
    expect(a).toBe(b);
    expect(rulesHash(PRESETS.careful)).not.toBe(a);
  });
});

describe("buildCommit", () => {
  it("makes an unsigned transaction that the wallet pays for, carrying the memo", async () => {
    const c = await buildCommit(WALLET, PRESETS.balanced, "11111111111111111111111111111111");
    const tx = VersionedTransaction.deserialize(Buffer.from(c.transaction, "base64"));
    expect(tx.message.staticAccountKeys[0].toString()).toBe(WALLET);
    expect(tx.message.staticAccountKeys.map(String)).toContain(MEMO_PROGRAM);
    expect(Buffer.from(tx.message.compiledInstructions[0].data).toString()).toBe(memoText(rulesHash(PRESETS.balanced)));
    expect(tx.signatures.every((s) => s.every((x) => x === 0))).toBe(true);
  });
});

describe("checkCommit", () => {
  const hash = rulesHash(PRESETS.balanced);
  const tx = (over: Partial<{ err: unknown; signer: string; memo: string; program: string }> = {}): ParsedTx => ({
    blockTime: 1_800_000_000,
    meta: { err: over.err ?? null },
    transaction: { message: { accountKeys: [{ pubkey: over.signer ?? WALLET, signer: true }], instructions: [{ programId: over.program ?? MEMO_PROGRAM, parsed: over.memo ?? memoText(hash) }] } },
  });
  it("accepts a successful memo signed by the wallet", () => {
    expect(checkCommit(tx(), WALLET, hash)).toEqual({ committedAt: 1_800_000_000 });
    expect(checkCommit({ ...tx(), blockTime: 1_800_000_000n }, WALLET, hash)).toEqual({ committedAt: 1_800_000_000 });
  });
  it("rejects a failed transaction, another signer, another memo or another program", () => {
    expect(checkCommit(tx({ err: "x" }), WALLET, hash)).toBeNull();
    expect(checkCommit(tx({ signer: "other" }), WALLET, hash)).toBeNull();
    expect(checkCommit(tx({ memo: memoText("0".repeat(64)) }), WALLET, hash)).toBeNull();
    expect(checkCommit(tx({ program: "other" }), WALLET, hash)).toBeNull();
  });
});
