import { RULE_CAP, RULE_INT, RULE_ORDER } from "./copy";
import type { Rules } from "./types";

const toUrl = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));

/** A rule set as a short string for a link. Numbers and nulls only, so there is nothing personal in it. */
export function encodeRules(rules: Rules): string {
  const o: Record<string, number | null> = {};
  // only the rules that are on: an absent rule is off, which keeps the link short
  for (const k of RULE_ORDER) if (rules[k] != null) o[k] = rules[k] as number;
  return toUrl(JSON.stringify(o));
}

/**
 * Read a shared rule set. Anything that is not exactly what encodeRules writes is rejected, never partly applied:
 * a link comes from someone else, so every value is checked against the same limits the server uses.
 */
export function decodeRules(s: string | null | undefined): Rules | null {
  if (!s || s.length > 600) return null;
  try {
    const o = JSON.parse(fromUrl(s));
    if (!o || typeof o !== "object" || Array.isArray(o)) return null;
    const out: Record<string, number | null> = {};
    let any = false;
    for (const k of Object.keys(o)) if (!(RULE_ORDER as string[]).includes(k)) return null;
    for (const k of RULE_ORDER) {
      const v = (o as Record<string, unknown>)[k];
      if (v === undefined || v === null) { out[k] = null; continue; }
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > RULE_CAP[k]) return null;
      if (RULE_INT[k] && !Number.isInteger(v)) return null;
      out[k] = v; any = true;
    }
    return any ? (out as unknown as Rules) : null;
  } catch {
    return null;
  }
}
