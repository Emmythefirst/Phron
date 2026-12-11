import { RULE_LABEL, RULE_ORDER, type RuleUnit } from "./copy";
import type { Rules } from "./types";

/** The largest value each unit accepts: the same limits the server enforces. */
export const RULE_MAX: Record<RuleUnit, number> = { "%": 100, days: 3650, swaps: 200, $: 1_000_000 };

const toUrl = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));

/** A rule set as a short string for a link. Numbers and nulls only, so there is nothing personal in it. */
export function encodeRules(rules: Rules): string {
  const o: Record<string, number | null> = {};
  for (const k of RULE_ORDER) o[k] = rules[k] ?? null;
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
      const unit = RULE_LABEL[k].unit;
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > RULE_MAX[unit]) return null;
      if (unit === "swaps" && !Number.isInteger(v)) return null;
      out[k] = v; any = true;
    }
    return any ? (out as unknown as Rules) : null;
  } catch {
    return null;
  }
}
