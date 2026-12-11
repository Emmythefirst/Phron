import { cgGet } from "./client.ts";

export interface TokenIndicators {
  top10Pct: number | null;
  holderCount: number | null;
  /** true = an authority is set (can mint / freeze); null = unknown */
  mintAuthoritySet: boolean | null;
  freezeAuthoritySet: boolean | null;
  firstPoolCreatedAt: number | null; // unix seconds
  /** dollars in the token's biggest pool; null = unknown */
  liquidityUsd: number | null;
}

const cache = new Map<string, { at: number; v: TokenIndicators }>();

const authority = (v: unknown): boolean | null => (v == null ? null : String(v).toLowerCase() === "no" ? false : true);

/** Observed indicators only. These are never a safety rating. */
export async function tokenIndicators(mint: string): Promise<TokenIndicators> {
  const hit = cache.get(mint);
  if (hit && Date.now() - hit.at < 30 * 60 * 1000) return hit.v;
  const v: TokenIndicators = { top10Pct: null, holderCount: null, mintAuthoritySet: null, freezeAuthoritySet: null, firstPoolCreatedAt: null, liquidityUsd: null };
  const [info, pools] = await Promise.allSettled([
    cgGet(`/onchain/networks/solana/tokens/${mint}/info`),
    cgGet(`/onchain/networks/solana/tokens/${mint}/pools`, { page: 1 }),
  ]);
  if (info.status === "fulfilled") {
    const a = info.value.data?.attributes ?? {};
    const t10 = Number(a.holders?.distribution_percentage?.top_10);
    v.top10Pct = Number.isFinite(t10) ? t10 : null;
    v.holderCount = a.holders?.count ?? null;
    v.mintAuthoritySet = authority(a.mint_authority);
    v.freezeAuthoritySet = authority(a.freeze_authority);
  }
  if (pools.status === "fulfilled") {
    const times = (pools.value.data ?? [])
      .map((p: any) => Date.parse(p.attributes?.pool_created_at))
      .filter((n: number) => Number.isFinite(n));
    if (times.length) v.firstPoolCreatedAt = Math.floor(Math.min(...times) / 1000);
    const liq = (pools.value.data ?? []).map((p: any) => Number(p.attributes?.reserve_in_usd)).filter((n: number) => Number.isFinite(n) && n >= 0);
    if (liq.length) v.liquidityUsd = Math.max(...liq);
  }
  cache.set(mint, { at: Date.now(), v });
  return v;
}
