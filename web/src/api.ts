import type { Attribution, Commit, Narration, Review, RulesState, Rules, Scenario, SwapPreview, WeeklySummary } from "./types";

export class ApiError extends Error {
  constructor(message: string, public status: number, public body?: any) {
    super(message);
  }
}

async function http<T>(method: string, path: string, body?: unknown, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Could not reach Phron's server. Check your connection and try again.", 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(json?.error ?? `Something went wrong (${res.status}).`, res.status, json);
  return json as T;
}

export const api = {
  sample: () => http<{ address: string }>("GET", "/api/sample"),
  review: async (address: string, preset?: string) => {
    const r = await http<Review>("GET", `/api/review/${address}${preset ? `?preset=${preset}` : ""}`);
    if (import.meta.env.DEV) { const { applyMode, currentMode } = await import("./dev/worstCase"); return applyMode(r, currentMode()); }
    return r;
  },
  narration: (address: string) => http<Narration>("GET", `/api/narration/${address}`),
  attribution: () => http<Attribution>("GET", "/api/attribution"),
  presets: () => http<Record<string, Rules>>("GET", "/api/presets"),
  rules: (address: string) => http<RulesState>("GET", `/api/rules/${address}`),
  scenario: (address: string, token: string, fraction: number) =>
    http<Scenario>("POST", "/api/options/scenario", { address, token, fraction }),
  swap: (address: string, token: string, fraction: number) =>
    http<SwapPreview>("POST", "/api/options/swap", { address, token, fraction }),
  nonce: (address: string) => http<{ nonce: string; message: string }>("POST", "/api/auth/nonce", { address }),
  verify: (address: string, nonce: string, signature: string) =>
    http<{ token: string; address: string }>("POST", "/api/auth/verify", { address, nonce, signature }),
  weeklyEmail: (address: string) => http<WeeklySummary>("GET", `/api/weekly-email/${address}`),
  commit: (address: string) => http<{ commit: Commit | null }>("GET", `/api/rules/${address}/commit`),
  buildCommit: (address: string, token: string) => http<{ transaction: string; hash: string }>("POST", `/api/rules/${address}/commit/build`, {}, token),
  recordCommit: (address: string, token: string, signature: string) => http<{ commit?: Commit; pending?: boolean }>("POST", `/api/rules/${address}/commit`, { signature }, token),
  setRules: (address: string, token: string, body: { preset: string } | { params: Rules }) =>
    http<RulesState>("PUT", `/api/rules/${address}`, body, token),
  track: (address: string, token: string) => http<{ saved: boolean }>("POST", `/api/track/${address}`, undefined, token),
  setEmail: (address: string, token: string, email: string | null, weekly: boolean, alerts: boolean) =>
    http<{ ok: boolean }>("PUT", `/api/email/${address}`, { email, weekly, alerts }, token),
  emailSettings: (address: string, token: string) =>
    http<{ email: string | null; weekly: boolean; alerts: boolean }>("GET", `/api/email/${address}`, undefined, token),
  sendTestEmail: (address: string, token: string) =>
    http<{ status: string }>("POST", `/api/email/${address}/test`, undefined, token),
  deleteMe: (address: string, token: string) => http<{ deleted: boolean }>("DELETE", `/api/me/${address}`, undefined, token),
};
