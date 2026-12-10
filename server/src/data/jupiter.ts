import { USDC_MINT } from "../engine/types.ts";
import { resilientFetch } from "./net.ts";

const BASE = process.env.JUPITER_QUOTE_URL ?? "https://lite-api.jup.ag/swap/v1/quote";

export type ExitQuote =
  | { status: "ok"; fraction: number; outUsdc: number; costPct: number; priceImpactPct: number }
  | { status: "no_route"; fraction: number }
  | { status: "error"; fraction: number; message: string };

const cache = new Map<string, { at: number; v: ExitQuote }>();
const SWAP_URL = process.env.JUPITER_SWAP_URL ?? "https://lite-api.jup.ag/swap/v1/swap";

/** Raw Jupiter quote (needed to build a swap). Throws with the Jupiter error code when there is no route. */
export async function fetchQuoteRaw(inputMint: string, outputMint: string, amount: string, slippageBps = 50): Promise<any> {
  const url = `${BASE}?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amount}&slippageBps=${slippageBps}`;
  const res = await resilientFetch(url, { signal: AbortSignal.timeout(15000) });
  const body: any = await res.json().catch(() => null);
  if (!body?.outAmount) throw Object.assign(new Error(String(body?.error ?? `quote failed (${res.status})`)), { code: body?.errorCode ?? "QUOTE_FAILED" });
  return body;
}

/** Ask Jupiter to build an UNSIGNED swap transaction. Phron never signs or holds keys: the person signs in their own wallet. */
export async function buildSwapTransaction(quoteResponse: unknown, userPublicKey: string): Promise<{ swapTransaction: string; lastValidBlockHeight: number }> {
  const res = await resilientFetch(SWAP_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ quoteResponse, userPublicKey, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true }),
    signal: AbortSignal.timeout(20000),
  });
  const body: any = await res.json().catch(() => null);
  if (!body?.swapTransaction) throw new Error(String(body?.error ?? `swap build failed (${res.status})`));
  return { swapTransaction: body.swapTransaction, lastValidBlockHeight: body.lastValidBlockHeight };
}

/**
 * What would selling `fraction` of the position into USDC return right now?
 * Exit cost = 1 - quoteOut / paperValue (paper value = balance x CoinGecko price).
 */
export async function exitQuote(mint: string, balanceRaw: string, paperUsd: number, fraction: number): Promise<ExitQuote> {
  const amount = (BigInt(balanceRaw) * BigInt(Math.round(fraction * 1000))) / 1000n;
  if (amount <= 0n) return { status: "error", fraction, message: "amount rounds to zero" };
  const key = `${mint}:${amount}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;

  let v: ExitQuote;
  try {
    const url = `${BASE}?inputMint=${mint}&outputMint=${USDC_MINT}&amount=${amount}&slippageBps=50`;
    const res = await resilientFetch(url, { signal: AbortSignal.timeout(15000) });
    const body: any = await res.json().catch(() => null);
    if (body?.outAmount) {
      const out = Number(body.outAmount) / 1e6;
      const paper = paperUsd * fraction;
      v = {
        status: "ok", fraction, outUsdc: out,
        costPct: paper > 0 ? Math.max(0, (1 - out / paper) * 100) : 0,
        priceImpactPct: Number(body.priceImpactPct) * 100,
      };
    } else if (body?.errorCode === "TOKEN_NOT_TRADABLE" || body?.errorCode === "COULD_NOT_FIND_ANY_ROUTE") {
      v = { status: "no_route", fraction };
    } else {
      v = { status: "error", fraction, message: String(body?.error ?? res.status) };
    }
  } catch (e) {
    v = { status: "error", fraction, message: e instanceof Error ? e.message : String(e) };
  }
  if (v.status !== "error") cache.set(key, { at: Date.now(), v }); // never pin a transient failure
  return v;
}
