import { PublicKey } from "@solana/web3.js";
import { cgGet } from "./client.ts";
import { resilientFetch } from "./net.ts";
import { Holding, NATIVE_SOL, SOL_MINT, Swap, kindOf, normMint } from "../engine/types.ts";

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
  const out: (Transfer & { other?: string })[] = [];
  for (const r of rows) {
    const a = r.attributes;
    const amount = num(a.amount);
    if (amount == null || amount === 0) continue;
    out.push({
      ts: unix(a.block_timestamp), tx: a.tx_hash, token: a.token_address,
      amount: Math.abs(amount), direction: a.direction, symbol: a.symbol,
      other: a.direction === "out" ? a.to_address : a.from_address,
    });
  }
  const kept = await dropWraps(out, address);
  return { transfers: kept.map(({ other: _, ...t }) => ({ ...t, token: normMint(t.token) })), truncated };
}

/** what a wrap may carry on top of what is paid out of it: the rent of the temporary account */
const WRAP_SPARE = 0.003;
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const ASSOCIATED_PROGRAM = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";

/** The wallet's own wrapped-SOL account. Its address follows from the wallet's, so it can be worked out, not guessed. */
export async function wrappedSolAccount(owner: string): Promise<string> {
  const seeds = [new PublicKey(owner).toBytes(), new PublicKey(TOKEN_PROGRAM).toBytes(), new PublicKey(SOL_MINT).toBytes()];
  return (await PublicKey.findProgramAddress(seeds, new PublicKey(ASSOCIATED_PROGRAM)))[0].toBase58();
}

type Row = { tx: string; direction: string; token: string; amount: number; other?: string };

/**
 * Buying with SOL wraps it first. CoinGecko lists the SOL moved into a wrapped-SOL account of the wallet's and then the
 * wrapped SOL paid out of it, which is the same money twice. The same happens in reverse on the way in. These are the
 * plain-SOL rows that could be that move: same transaction and direction, and just enough to cover the wrapped rows.
 */
export function wrapCandidates<T extends Row>(rows: T[]): T[] {
  const wrapped = new Map<string, number>();
  for (const r of rows) if (r.token === SOL_MINT) wrapped.set(`${r.tx} ${r.direction}`, (wrapped.get(`${r.tx} ${r.direction}`) ?? 0) + r.amount);
  return rows.filter((r) => {
    const sum = wrapped.get(`${r.tx} ${r.direction}`);
    return r.token === NATIVE_SOL && sum != null && r.amount >= sum - 1e-9 && r.amount <= sum + WRAP_SPARE;
  });
}

/**
 * Drops one such row per transaction and direction, and only when its other side is an account of the wallet's own:
 * SOL sent to anyone else is never touched, whatever its amount.
 */
export function withoutWraps<T extends Row>(rows: T[], isOwn: (tx: string, account: string) => boolean): T[] {
  const dropped = new Map<string, T>();
  for (const r of wrapCandidates(rows)) {
    const key = `${r.tx} ${r.direction}`;
    if (!dropped.has(key) && r.other && isOwn(r.tx, r.other)) dropped.set(key, r);
  }
  const gone = new Set(dropped.values());
  return rows.filter((r) => !gone.has(r));
}

/** The parts of a parsed transaction needed to tell what an account was. */
export interface ParsedInstructions {
  transaction: { message: { instructions: { parsed?: any }[] } };
  meta?: { innerInstructions?: { instructions: { parsed?: any }[] }[] | null } | null;
}

/** True when the transaction shows `account` was a wrapped-SOL account of `owner`: set up for them, or closed back to them. */
export function isWrapAccount(tx: ParsedInstructions, account: string, owner: string): boolean {
  const all = [...tx.transaction.message.instructions, ...(tx.meta?.innerInstructions ?? []).flatMap((i) => i.instructions)];
  return all.some((i) => {
    const type = i.parsed?.type, info = i.parsed?.info;
    if (!info || info.account !== account) return false;
    if (typeof type === "string" && type.startsWith("initializeAccount")) return info.owner === owner && info.mint === SOL_MINT;
    return type === "closeAccount" && info.destination === owner && info.owner === owner;
  });
}

const proven = new Map<string, boolean>(); // "tx account owner" -> what the chain said; a transaction never changes
const MAX_LOOKUPS = 10;

/** Asks Solana about one transaction. A failed request proves nothing and is not remembered. */
async function wrapOnChain(tx: string, account: string, owner: string): Promise<boolean> {
  const key = `${tx} ${account} ${owner}`;
  const hit = proven.get(key);
  if (hit !== undefined) return hit;
  try {
    const res = await resilientFetch(process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [tx, { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "confirmed" }] }),
      signal: AbortSignal.timeout(8000),
    });
    const found = ((await res.json()) as { result?: ParsedInstructions | null }).result;
    if (!found) return false;
    const yes = isWrapAccount(found, account, owner);
    proven.set(key, yes);
    return yes;
  } catch {
    return false;
  }
}

/**
 * Removes the double-listed SOL. The wallet's usual wrapped-SOL account is known from its address; anything else that
 * looks like a wrap (some apps use a throwaway account) is checked against the transaction on the chain.
 */
async function dropWraps<T extends Row>(rows: T[], owner: string): Promise<T[]> {
  const candidates = wrapCandidates(rows);
  if (candidates.length === 0) return rows;
  const usual = await wrappedSolAccount(owner);
  const settled = new Set(candidates.filter((r) => r.other === usual).map((r) => `${r.tx} ${r.direction}`));
  const doubtful = candidates.filter((r) => r.other && r.other !== usual && !settled.has(`${r.tx} ${r.direction}`)).slice(0, MAX_LOOKUPS);
  const checked = new Set<string>();
  for (const r of doubtful) if (await wrapOnChain(r.tx, r.other!, owner)) checked.add(`${r.tx} ${r.other}`);
  return withoutWraps(rows, (tx, account) => account === usual || checked.has(`${tx} ${account}`));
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

/** A movement worth less than this share of the main one is rent, a tip or a network fee, not a side of the swap. */
const DUST_SHARE = 0.02;

/**
 * What each swap really cost the wallet. The trade list says which transactions were swaps, and at what prices, but it
 * can name only one hop of a routed trade (USDC -> SOL -> token listed as SOL -> token) and leaves out app fees. The
 * transfers show what actually left and arrived, so amounts come from them. A transaction whose transfers do not show
 * both sides keeps what the trade list says.
 *
 * A swap cost is only measured when both sides are priced at the moment of the trade (from the trade list, or a
 * stablecoin). A day's closing price can be far from that moment, and the difference is price movement, not a cost: so
 * when only one side is priced at the fill, the other is taken to be worth the same.
 */
export function swapsFrom(legs: TradeLeg[], transfers: Transfer[], priceAt: (token: string, ts: number) => number | null): Swap[] {
  const listed = new Map(collapseSwaps(legs).map((s) => [s.tx, s]));
  const prices = new Map<string, number>(); // "tx token" -> price at the fill, from the trade list
  for (const l of legs) {
    if (l.fromPriceUsd != null) prices.set(`${l.tx} ${l.fromToken}`, l.fromPriceUsd);
    if (l.toPriceUsd != null) prices.set(`${l.tx} ${l.toToken}`, l.toPriceUsd);
  }
  const moved = new Map<string, Map<string, number>>();
  for (const t of transfers) {
    const m = moved.get(t.tx) ?? moved.set(t.tx, new Map()).get(t.tx)!;
    m.set(t.token, (m.get(t.token) ?? 0) + (t.direction === "in" ? t.amount : -t.amount));
  }
  const out: Swap[] = [];
  for (const tx of new Set(legs.map((l) => l.tx))) {
    const ts = Math.min(...legs.filter((l) => l.tx === tx).map((l) => l.ts));
    const sides = [...(moved.get(tx) ?? [])].map(([token, amt]) => {
      const atFill = prices.get(`${tx} ${token}`) ?? (kindOf(token) === "stable" ? 1 : undefined);
      const price = atFill ?? priceAt(token, ts);
      return { token, amt, usd: price == null ? null : Math.abs(amt) * price, sure: atFill != null };
    });
    const side = (list: typeof sides) => {
      const sorted = list.sort((a, b) => (b.usd ?? 0) - (a.usd ?? 0));
      const main = sorted[0];
      if (!main) return null;
      const real = sorted.filter((x) => x === main || x.usd == null || main.usd == null || x.usd >= main.usd * DUST_SHARE);
      return { token: main.token, amount: Math.abs(main.amt), usd: real.every((x) => x.usd != null) ? real.reduce((s, x) => s + x.usd!, 0) : null, sure: real.every((x) => x.sure) };
    };
    const i = side(sides.filter((x) => x.amt < 0));
    const o = side(sides.filter((x) => x.amt > 0));
    if (i && o) {
      const both = i.sure && o.sure;
      const worth = i.sure ? i.usd : o.sure ? o.usd : (i.usd ?? o.usd);
      out.push({ ts, tx, tokenIn: i.token, amountIn: i.amount, tokenOut: o.token, amountOut: o.amount, inUsd: both ? i.usd : worth, outUsd: both ? o.usd : worth });
    }
    else if (listed.has(tx)) out.push(listed.get(tx)!);
  }
  return out.sort((a, b) => a.ts - b.ts);
}
