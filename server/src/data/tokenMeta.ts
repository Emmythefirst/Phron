import { cgGet } from "./client.ts";

/** Only CoinGecko's own image hosts. Token metadata can point anywhere; we never hand the browser an arbitrary URL. */
const ALLOWED_HOSTS = new Set(["assets.geckoterminal.com", "coin-images.coingecko.com", "assets.coingecko.com"]);

export function safeImageUrl(u: unknown): string | null {
  try {
    const url = new URL(String(u));
    return url.protocol === "https:" && ALLOWED_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

const HIT_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 10 * 60 * 1000;
const cache = new Map<string, { at: number; v: string | null }>();

/** Token logos from CoinGecko, up to 30 per request. A token without a usable logo maps to null (the UI shows its initial). */
export async function tokenImages(mints: string[]): Promise<Map<string, string | null>> {
  const out = new Map<string, string | null>();
  const need: string[] = [];
  for (const m of new Set(mints)) {
    const hit = cache.get(m);
    if (hit && Date.now() - hit.at < (hit.v ? HIT_TTL : MISS_TTL)) out.set(m, hit.v);
    else need.push(m);
  }
  for (let i = 0; i < need.length; i += 30) {
    const chunk = need.slice(i, i + 30);
    try {
      const r = await cgGet(`/onchain/networks/solana/tokens/multi/${chunk.join(",")}`);
      const found = new Map<string, string | null>();
      for (const t of r.data ?? []) found.set(String(t.attributes?.address), safeImageUrl(t.attributes?.image_url));
      for (const m of chunk) {
        const v = found.get(m) ?? null;
        cache.set(m, { at: Date.now(), v });
        out.set(m, v);
      }
    } catch {
      for (const m of chunk) out.set(m, null); // not cached: try again next time
    }
  }
  return out;
}
