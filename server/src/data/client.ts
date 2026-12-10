import { readFileSync } from "node:fs";
import { resilientFetch } from "./net.ts";

// Minimal .env loader (no dependency). Real env vars win.
try {
  for (const line of readFileSync(new URL("../../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
} catch {
  /* no .env: rely on real environment */
}

const BASE = () => process.env.COINGECKO_BASE_URL ?? "https://pro-api.coingecko.com/api/v3";

export class CgError extends Error {
  constructor(public status: number, public body: unknown, path: string) {
    super(`CoinGecko ${status} on ${path}`);
  }
}

export const stats = { calls: 0 };

type Params = Record<string, string | number | boolean | undefined>;

/** GET with retry on network errors, 429 and 5xx. Key stays server-side and is never logged. */
export async function cgGet<T = any>(path: string, params: Params = {}, tries = 4): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error("COINGECKO_API_KEY is not set (see .env.example)");
  const url = new URL(BASE() + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try {
      stats.calls++;
      const res = await resilientFetch(url, { headers: { "x-cg-pro-api-key": key }, signal: AbortSignal.timeout(20000) });
      if (res.status === 429 || res.status >= 500) {
        last = new CgError(res.status, null, path);
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
        continue;
      }
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new CgError(res.status, body, path);
      return body as T;
    } catch (e) {
      if (e instanceof CgError) throw e;
      last = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}
