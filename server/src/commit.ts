/**
 * "Commit this rulebook": the person writes a fingerprint of their rules to Solana in a Memo, signed by their own
 * wallet. It proves that wallet held those rules at that time. It does not prove anything about the score.
 * Only the hash goes on chain, never the limits. Phron builds the transaction unsigned and never holds a key.
 */
import { createHash } from "node:crypto";
import { Connection, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import type { Rules } from "./engine/rules.ts";

export const MEMO_PROGRAM = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

/** The same rules always give the same hash: keys sorted, rules that are off left out. */
export function rulesHash(rules: Rules): string {
  const on = Object.entries(rules).filter(([, v]) => v != null).sort(([a], [b]) => (a < b ? -1 : 1));
  return createHash("sha256").update(JSON.stringify(on)).digest("hex");
}

export const memoText = (hash: string) => `phron:rules:v1:${hash}`;

const connection = () => new Connection(process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com", "confirmed");

/** An unsigned transaction carrying the memo, paid and signed by the wallet itself. */
export async function buildCommit(address: string, rules: Rules, blockhash?: string) {
  const payer = new PublicKey(address);
  const hash = rulesHash(rules);
  const ix = new TransactionInstruction({
    programId: new PublicKey(MEMO_PROGRAM),
    keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
    data: Buffer.from(memoText(hash), "utf8"),
  });
  const recentBlockhash = (blockhash ?? (await connection().getLatestBlockhash("finalized")).blockhash) as Awaited<ReturnType<Connection["getLatestBlockhash"]>>["blockhash"];
  const message = new TransactionMessage({ payerKey: payer, recentBlockhash, instructions: [ix] }).compileToV0Message();
  return { transaction: Buffer.from(new VersionedTransaction(message).serialize()).toString("base64"), hash, memo: memoText(hash) };
}

/** The parts of a parsed transaction the check needs. */
export interface ParsedTx {
  blockTime?: number | bigint | null;
  meta?: { err: unknown } | null;
  transaction: { message: { accountKeys: { pubkey: unknown; signer: boolean }[]; instructions: { programId: unknown; parsed?: unknown }[] } };
}

/** Succeeded, signed by this wallet, and carrying exactly this memo. */
export function checkCommit(tx: ParsedTx, address: string, hash: string): { committedAt: number } | null {
  if (!tx.meta || tx.meta.err || !tx.blockTime) return null;
  const m = tx.transaction.message;
  if (!m.accountKeys.some((k) => k.signer && String(k.pubkey) === address)) return null;
  const has = m.instructions.some((i) => String(i.programId) === MEMO_PROGRAM && i.parsed === memoText(hash));
  return has ? { committedAt: Number(tx.blockTime) } : null; // the client library returns a BigInt, which JSON cannot carry
}

/** Reads the transaction from the chain, waiting briefly for it to confirm. "pending" = not visible yet. */
export async function verifyCommit(signature: string, address: string, hash: string): Promise<{ committedAt: number } | "pending" | null> {
  const conn = connection();
  for (let attempt = 0; attempt < 6; attempt++) {
    const tx = await conn.getParsedTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (tx) return checkCommit(tx as unknown as ParsedTx, address, hash);
    await new Promise((r) => setTimeout(r, 2000));
  }
  return "pending";
}
