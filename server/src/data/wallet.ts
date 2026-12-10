import { cgGet } from "./client.ts";
import { Holding, Swap, normMint } from "../engine/types.ts";

const DAY = 86400;
const WINDOW = 29 * DAY; // CoinGecko max is 30 days; stay under it
const MAX_PAGES_PER_WINDOW = 10; // 3000 rows per window

export interface Transfer {
  ts: number;
  tx: string;
  token: string; // normalised mint
  amount: number; // always positive
  direction: "in" | "out";
  symbol?: string | null;
}

export interface TradeLeg {
  ts: number;
  tx: string;
  fromToken: string;
  toToken: string;
  fromAmount: number;
  toAmount: number;
  fromPriceUsd: number | null;
  toPriceUsd: number | null;
}

const num = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const unix = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);

export async function fetchBalances(address: string): Promise<{ holdings: Holding[]; totalUsd: number }> {
  const holdings: Holding[] = [];
  let totalUsd = 0;
  for (let page = 1; page <= 5; page++) {
    const r = await cgGet(`/onchain/wallets/${address}/balances`, { networks: "solana", per_page: 100, page });
    const a = r.data.attributes;
    totalUsd = Number(a.total_value_usd) || 0;
    for (const b of a.balances as any[]) {
      holdings.push({
        token: normMint(b.address),
        symbol: b.symbol,
        balance: Number(b.balance),
        balanceRaw: b.balance_raw,
        decimals: b.decimals,
        priceUsd: num(b.price_usd),
        reserveUsd: num(b.total_reserve_in_usd),
      });
    }
    if ((a.balances as any[]).length < 100) break;
  }
  // native SOL and wSOL collapse to one holding
  const merged = new Map<string, Holding>();
  for (const h of holdings) {
    const cur = merged.get(h.token);
    if (!cur) merged.set(h.token, { ...h });
    else {
      cur.balance += h.balance;
      cur.balanceRaw = String(BigInt(cur.balanceRaw ?? "0") + BigInt(h.balanceRaw ?? "0"));
      cur.priceUsd = cur.priceUsd ?? h.priceUsd;
    }
  }
  return { holdings: [...merged.values()], totalUsd };
}

async function pageWindow(kind: "trades" | "transfers", address: string, from: number, to: number) {
  const rows: any[] = [];
  let cursor: string | undefined;
  let truncated = false;
  for (let i = 0; i < MAX_PAGES_PER_WINDOW; i++) {
    const r = await cgGet(`/onchain/networks/solana/wallets/${address}/${kind}`, { from, to, per_page: 300, cursor });
    rows.push(...r.data);
    cursor = r.meta?.next_cursor ?? undefined;
    if (!cursor) return { rows, truncated };
  }
  truncated = true;
  return { rows, truncated };
}

async function fetchRange(kind: "trades" | "transfers", address: string, from: number, toRequested: number) {
  const rows: any[] = [];
  let truncated = false;
  // CoinGecko rejects a `to` in its future; local clocks (e.g. WSL) can run a little fast, so keep a margin.
  const to = Math.min(toRequested, Math.floor(Date.now() / 1000) - 60);
  for (let end = to; end > from; end -= WINDOW) {
    const start = Math.max(from, end - WINDOW);
    const w = await pageWindow(kind, address, start, end);
    rows.push(...w.rows);
    truncated ||= w.truncated;
  }
  // de-duplicate rows that straddle window edges
  const seen = new Set<string>();
  return { rows: rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true))), truncated };
}

export async function fetchTransfers(address: string, from: number, to: number) {
  const { rows, truncated } = await fetchRange("transfers", address, from, to);
  const out: Transfer[] = [];
  for (const r of rows) {
    const a = r.attributes;
    const amount = num(a.amount);
    if (amount == null || amount === 0) continue;
    out.push({
      ts: unix(a.block_timestamp), tx: a.tx_hash, token: normMint(a.token_address),
      amount: Math.abs(amount), direction: a.direction, symbol: a.symbol,
    });
  }
  return { transfers: out, truncated };
}

export async function fetchTrades(address: string, from: number, to: number) {
  const { rows, truncated } = await fetchRange("trades", address, from, to);
  const legs: TradeLeg[] = rows
    .filter((r) => !r.attributes.is_anomalous)
    .map((r) => {
      const a = r.attributes;
      return {
        ts: unix(a.block_timestamp), tx: a.tx_hash,
        fromToken: normMint(a.from_token_address), toToken: normMint(a.to_token_address),
        fromAmount: Number(a.from_token_amount), toAmount: Number(a.to_token_amount),
        fromPriceUsd: num(a.price_from_in_usd), toPriceUsd: num(a.price_to_in_usd),
      };
    });
  return { legs, truncated };
}

/**
 * Collapse trade legs into one swap per transaction. Multi-hop legs cancel out through the
 * intermediate tokens, leaving what the wallet really gave and received.
 */
export function collapseSwaps(legs: TradeLeg[]): Swap[] {
  const byTx = new Map<string, TradeLeg[]>();
  for (const l of legs) byTx.set(l.tx, [...(byTx.get(l.tx) ?? []), l]);
  const swaps: Swap[] = [];
  for (const [tx, ls] of byTx) {
    const net = new Map<string, { amt: number; price: number | null }>();
    const bump = (t: string, d: number, p: number | null) => {
      const c = net.get(t) ?? { amt: 0, price: null };
      c.amt += d;
      c.price = c.price ?? p;
      net.set(t, c);
    };
    for (const l of ls) {
      bump(l.fromToken, -l.fromAmount, l.fromPriceUsd);
      bump(l.toToken, l.toAmount, l.toPriceUsd);
    }
    const eps = (t: string) => Math.abs(net.get(t)!.amt) < 1e-9 * Math.max(1, ...ls.map((l) => Math.max(l.fromAmount, l.toAmount)));
    const ins = [...net].filter(([t, v]) => v.amt < 0 && !eps(t));
    const outs = [...net].filter(([t, v]) => v.amt > 0 && !eps(t));
    if (!ins.length || !outs.length) continue;
    const usd = (arr: typeof ins) => (arr.every(([, v]) => v.price != null) ? arr.reduce((s, [, v]) => s + Math.abs(v.amt) * v.price!, 0) : null);
    const main = (arr: typeof ins) => arr.sort((a, b) => Math.abs(b[1].amt) * (b[1].price ?? 0) - Math.abs(a[1].amt) * (a[1].price ?? 0))[0];
    const i = main(ins);
    const o = main(outs);
    swaps.push({
      ts: Math.min(...ls.map((l) => l.ts)), tx,
      tokenIn: i[0], amountIn: Math.abs(i[1].amt), tokenOut: o[0], amountOut: o[1].amt,
      inUsd: usd(ins), outUsd: usd(outs),
    });
  }
  return swaps.sort((a, b) => a.ts - b.ts);
}
