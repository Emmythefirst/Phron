import type { Ring, RuleKey } from "./types";

export const MINUS = "−";

/** $1,284 for big numbers, $12.40 for small ones. */
export function usd(n: number | null | undefined, opts: { sign?: boolean; cents?: boolean } = {}): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  const abs = Math.abs(n);
  const digits = opts.cents || abs < 100 ? 2 : 0;
  const body = abs.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (n < 0 && Number(body.replace(/,/g, "")) !== 0) return `${MINUS}$${body}`;
  return `${opts.sign && Number(body.replace(/,/g, "")) !== 0 ? "+" : ""}$${body}`;
}

export function pct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return "n/a";
  if (n !== 0 && Math.abs(n) < 0.1) return "<0.1%";
  return `${n.toFixed(digits).replace(/\.0$/, "")}%`;
}

export function short(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}

export const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function weekday(ts: number): string {
  return DAY[new Date(ts * 1000).getUTCDay()];
}
export function dateLabel(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
export function ago(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export const RING_NAME: Record<Ring, string> = { allocation: "Allocation", exposure: "Exposure", exitReady: "Exit-ready", habits: "Habits" };
export const RING_COLOR: Record<Ring, string> = { allocation: "var(--blue)", exposure: "var(--kept)", exitReady: "#86B9F2", habits: "#0F766E" };
/** The same colours as literal values, for the canvas, which cannot read CSS variables. */
export const RING_HEX: Record<Ring, string> = { allocation: "#0070E0", exposure: "#111111", exitReady: "#86B9F2", habits: "#0F766E" };
export const RULE_RING: Record<RuleKey, Ring> = {
  maxSingleTokenPct: "allocation",
  minUsdcPct: "allocation",
  minTokenAgeDays: "exposure",
  maxTop10Pct: "exposure",
  maxExitCostPct: "exitReady",
  maxSwapsPerWeek: "habits",
  maxTradeUsd: "habits",
  maxBuyAfterRisePct: "habits",
  maxTokenCount: "allocation",
  maxLongTailPct: "allocation",
  minSolReserve: "exitReady",
  minLiquidityUsd: "exposure",
  maxAuthorityPct: "exposure",
};

const TOKEN_TINTS: [string, string][] = [
  ["#FFF1D6", "#8A4B00"], ["#E6F0FF", "#0058B0"], ["#F4F4F5", "#333333"], ["#CAFACE", "#0E7A2F"], ["#FFE8E6", "#B42318"],
];
export function tint(symbol: string | null, kind?: string): { bg: string; fg: string } {
  if (kind === "sol") return { bg: "#111111", fg: "#FFFFFF" };
  if (kind === "stable") return { bg: "#CAFACE", fg: "#0E7A2F" };
  let h = 0;
  for (const c of symbol ?? "?") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, fg] = TOKEN_TINTS[h % TOKEN_TINTS.length];
  return { bg, fg };
}
export function initial(symbol: string | null): string {
  const s = (symbol ?? "?").replace(/^[^\p{L}\p{N}]+/u, "");
  const first = s ? [...s][0] : "?";
  return first.toUpperCase();
}

/**
 * One or two letters for an avatar. A name gives its first two letters (Emmy gives EM), or the first letters of its
 * first two words (Jo Dane gives JD). With no name it is the first two characters of the address (6R).
 */
export function initials(name: string | null | undefined, address: string): string {
  const words = (name ?? "").trim().split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+/u, "")).filter(Boolean);
  if (words.length >= 2) return ([...words[0]][0] + [...words[1]][0]).toUpperCase();
  if (words.length === 1) return [...words[0]].slice(0, 2).join("").toUpperCase();
  return address.slice(0, 2).toUpperCase();
}

export const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

const LOGO_HOSTS = new Set(["assets.geckoterminal.com", "coin-images.coingecko.com", "assets.coingecko.com"]);
/** Only CoinGecko's own image hosts. The server filters too; the browser never loads an arbitrary token-metadata URL. */
export function safeLogo(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" && LOGO_HOSTS.has(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
}

/** A token price: $182.40, $0.0731, $0.00001234. Meme-coin prices need their leading zeros and four significant digits. */
export function price(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n <= 0) return "n/a";
  if (n >= 100) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  if (n >= 1) return "$" + n.toFixed(2);
  const lead = Math.floor(-Math.log10(n));
  return "$" + n.toFixed(Math.min(12, lead + 4));
}
