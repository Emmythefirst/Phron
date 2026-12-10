import { cgGet } from "./client.ts";

/** Display currencies. Onchain prices are USD only, so other currencies are converted with a USDC rate. */
export const CURRENCIES = ["usd", "eur", "gbp", "cad", "aud", "ngn", "php", "myr"] as const;
export type Currency = (typeof CURRENCIES)[number];

const cache = new Map<string, { at: number; rate: number }>();

/** Units of `currency` per 1 USD, derived from USDC's price in both (stated to the user, never hidden). */
export async function usdTo(currency: Currency): Promise<number> {
  if (currency === "usd") return 1;
  const hit = cache.get(currency);
  if (hit && Date.now() - hit.at < 10 * 60 * 1000) return hit.rate;
  const r = await cgGet("/simple/price", { ids: "usd-coin", vs_currencies: `usd,${currency}` });
  const usd = Number(r?.["usd-coin"]?.usd);
  const cur = Number(r?.["usd-coin"]?.[currency]);
  if (!(usd > 0) || !(cur > 0)) throw new Error(`no rate for ${currency}`);
  const rate = cur / usd;
  cache.set(currency, { at: Date.now(), rate });
  return rate;
}
