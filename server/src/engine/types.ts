// Normalised types the engine works on. Data adapters (CoinGecko, RPC) map into these.
// All USD values are plain numbers; null price means "cannot be priced" (never guess).

export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const NATIVE_SOL = "11111111111111111111111111111111";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

/** Native SOL and wrapped SOL are one asset in our layer. */
export function normMint(mint: string): string {
  return mint === NATIVE_SOL ? SOL_MINT : mint;
}

export type TokenKind = "sol" | "stable" | "other";

export function kindOf(mint: string): TokenKind {
  const m = normMint(mint);
  if (m === SOL_MINT) return "sol";
  if (m === USDC_MINT || m === USDT_MINT) return "stable";
  return "other";
}

export interface Holding {
  token: string; // normalised mint
  symbol?: string | null;
  balance: number;
  priceUsd: number | null;
  /** raw integer balance and decimals, when known (needed for Jupiter exit quotes) */
  balanceRaw?: string;
  decimals?: number;
  /** total pool reserve in USD (CoinGecko), when known */
  reserveUsd?: number | null;
}

export interface Snapshot {
  ts: number; // unix seconds
  holdings: Holding[];
}

/** External transfer in or out of the wallet that is NOT part of a swap. */
export interface Flow {
  ts: number;
  tx: string;
  token: string;
  amount: number;
  /** value at the time of the transfer; null if it could not be priced */
  usd: number | null;
  direction: "in" | "out";
}

/** One swap, collapsed per transaction. inUsd/outUsd are both at market (mid) prices at fill time. */
export interface Swap {
  ts: number;
  tx: string;
  tokenIn: string;
  amountIn: number;
  tokenOut: string;
  amountOut: number;
  inUsd: number | null;
  outUsd: number | null;
}

export interface EvidenceRef {
  kind: "tx" | "snapshot";
  id: string;
}
