import { Connection, VersionedTransaction } from "@solana/web3.js";
import { Rules, RuleCheck, TokenFacts, evaluateDay } from "./engine/rules.ts";
import { Snapshot, USDC_MINT, kindOf } from "./engine/types.ts";
import { buildSwapTransaction, exitQuote, fetchQuoteRaw } from "./data/jupiter.ts";
import type { Review } from "./review.ts";

export interface RuleChange {
  rule: keyof Rules;
  token?: string;
  before: RuleCheck["status"];
  after: RuleCheck["status"];
  valueBefore: number | null;
  valueAfter: number | null;
  limit: number;
}

export type Scenario =
  | { status: "no_route"; token: string; fraction: number; paperUsd: number }
  | { status: "unavailable"; reason: string }
  | {
      status: "ok";
      token: string;
      symbol: string | null;
      fraction: number;
      soldAmount: number;
      paperUsd: number;
      receiveUsdc: number;
      exitCostPct: number;
      priceImpactPct: number;
      shareBeforePct: number | null;
      shareAfterPct: number | null;
      ruleChanges: RuleChange[];
      /** observed outcome only; Phron does not say whether to do it */
      note: string;
    };

/** "What would happen to my rules if I sold this much?" Uses a live quote and re-runs the person's own rules. */
export async function scenario(review: Review, token: string, fraction: number): Promise<Scenario> {
  const h = review.now.holdings.find((x) => x.token === token);
  if (!h || h.kind !== "other" || h.priceUsd == null || h.paperUsd == null) return { status: "unavailable", reason: "This token is not priced, so there is nothing to compare." };
  if (!(fraction > 0 && fraction <= 1)) return { status: "unavailable", reason: "Amount must be between 0 and 100%." };

  if (!h.balanceRaw) return { status: "unavailable", reason: "Exact balance unavailable." };
  const q = await exitQuote(token, h.balanceRaw, h.paperUsd, fraction);
  if (q.status === "no_route") return { status: "no_route", token, fraction, paperUsd: h.paperUsd * fraction };
  if (q.status === "error") return { status: "unavailable", reason: q.message };

  const priced = review.now.holdings.filter((x) => x.priceUsd != null);
  const toSnap = (mutate: boolean): Snapshot => ({
    ts: Date.now() / 1000,
    holdings: priced.map((x) => {
      let balance = x.balance;
      if (mutate && x.token === token) balance *= 1 - fraction;
      if (mutate && x.token === USDC_MINT) balance += q.outUsdc;
      return { token: x.token, symbol: x.symbol, balance, priceUsd: x.priceUsd };
    }).concat(mutate && !priced.some((x) => x.token === USDC_MINT) ? [{ token: USDC_MINT, symbol: "USDC", balance: q.outUsdc, priceUsd: 1 }] : []),
  });

  const facts: Record<string, TokenFacts> = {};
  for (const x of review.now.holdings) if (x.kind === "other") facts[x.token] = x.facts;
  const before = evaluateDay(toSnap(false), review.rules, facts);
  const after = evaluateDay(toSnap(true), review.rules, facts);

  const changes: RuleChange[] = [];
  for (const a of after) {
    const b = before.find((x) => x.rule === a.rule && x.token === a.token);
    if (b && (b.status !== a.status || Math.abs((b.value ?? 0) - (a.value ?? 0)) > 0.05))
      changes.push({ rule: a.rule, token: a.token, before: b.status, after: a.status, valueBefore: b.value, valueAfter: a.value, limit: a.limit });
  }
  const total = priced.reduce((s, x) => s + (x.paperUsd ?? 0), 0);
  const totalAfter = total - h.paperUsd * fraction + q.outUsdc;
  return {
    status: "ok", token, symbol: h.symbol, fraction, soldAmount: h.balance * fraction, paperUsd: h.paperUsd * fraction,
    receiveUsdc: q.outUsdc, exitCostPct: q.costPct, priceImpactPct: q.priceImpactPct,
    shareBeforePct: h.sharePct, shareAfterPct: totalAfter > 0 ? (h.paperUsd * (1 - fraction) / totalAfter) * 100 : null,
    ruleChanges: changes,
    note: "This shows what the quote and your own rules say right now. It is one option among trimming, leaving it, or changing the rule.",
  };
}

export interface SwapPreview {
  swapTransaction: string; // base64, UNSIGNED
  lastValidBlockHeight: number;
  inAmount: string;
  outAmountUsdc: number;
  priceImpactPct: number;
  simulation: { ok: boolean; error: string | null; unitsConsumed: number | null; logsTail: string[] };
}

/**
 * Build an unsigned Jupiter swap (token -> USDC) and dry-run it with simulateTransaction.
 * The person signs it in their own wallet; nothing is sent from here.
 */
export async function previewSwap(owner: string, token: string, rawAmount: string): Promise<SwapPreview> {
  if (kindOf(token) === "stable") throw new Error("Already a stablecoin.");
  const quote = await fetchQuoteRaw(token, USDC_MINT, rawAmount, 50);
  const built = await buildSwapTransaction(quote, owner);
  const sim = await simulate(built.swapTransaction);
  return {
    ...built, inAmount: quote.inAmount, outAmountUsdc: Number(quote.outAmount) / 1e6,
    priceImpactPct: Number(quote.priceImpactPct) * 100, simulation: sim,
  };
}

export async function simulate(base64Tx: string): Promise<SwapPreview["simulation"]> {
  try {
    const conn = new Connection(process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com", "confirmed");
    const tx = VersionedTransaction.deserialize(Buffer.from(base64Tx, "base64"));
    const r = await conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: "confirmed" });
    return {
      ok: r.value.err == null,
      error: r.value.err ? JSON.stringify(r.value.err) : null,
      unitsConsumed: r.value.unitsConsumed != null ? Number(r.value.unitsConsumed) : null,
      logsTail: (r.value.logs ?? []).slice(-4),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e), unitsConsumed: null, logsTail: [] };
  }
}
