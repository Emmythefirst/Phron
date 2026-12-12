import { Rules, RuleCheck, TokenFacts } from "./rules.ts";

/**
 * Rules carry dates. A day is scored with the rules in force on that day, so widening a limit after a break cannot turn
 * old days green. Tightening applies at once; loosening starts the next UTC day.
 */
export interface RuleVersion {
  /** first UTC day (YYYY-MM-DD) this set is in force */
  from: string;
  rules: Rules;
}

/** Rules where a smaller number is the looser one ("at least" rules). Every other rule is "at most". */
export const MIN_RULES = new Set<keyof Rules>(["minUsdcPct", "minTokenAgeDays", "minSolReserve", "minLiquidityUsd"]);

/** Versions sorted oldest first. Days before the first one use the first one: history starts when rules are locked in. */
export function rulesOn(versions: RuleVersion[] | undefined, day: string, fallback: Rules): Rules {
  if (!versions?.length) return fallback;
  let hit = versions[0];
  for (const v of versions) if (v.from <= day) hit = v;
  return hit.rules;
}

const value = (r: Rules, k: keyof Rules): number | null => r[k] ?? null;

/** Does `next` allow more than `now` for this rule? Switching a rule off counts as looser. */
export function isLooser(k: keyof Rules, next: Rules, now: Rules): boolean {
  const a = value(next, k), b = value(now, k);
  if (b == null) return false;
  if (a == null) return true;
  return MIN_RULES.has(k) ? a < b : a > b;
}

const keys = (a: Rules, b: Rules) => [...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof Rules)[];
export const sameRules = (a: Rules, b: Rules) => keys(a, b).every((k) => value(a, k) === value(b, k));

/**
 * What saving `next` means. `current` is what is in force today (null when nothing was ever saved).
 * `today` is in force now; `tomorrow` is set only when something got looser and so has to wait.
 */
export function planSave(current: Rules | null, next: Rules): { today: Rules; tomorrow: Rules | null } {
  if (!current) return { today: next, tomorrow: null };
  const today = { ...next } as Record<keyof Rules, number | null>;
  for (const k of keys(current, next)) if (isLooser(k, next, current)) today[k] = value(current, k);
  const t = today as unknown as Rules;
  return { today: t, tomorrow: sameRules(t, next) ? null : next };
}

/**
 * A saved daily check keeps the facts that were only knowable then (holder share, exit cost, pool size, age).
 * Only those facts are reused; the pass or fail is worked out again from the rules dated for that day.
 */
export function factsFromSaved(saved: RuleCheck[]): { facts: Record<string, TokenFacts>; authorityShare: number | null } {
  const facts: Record<string, TokenFacts> = {};
  let authorityShare: number | null = null;
  for (const c of saved) {
    if (c.value == null) continue;
    if (c.rule === "maxAuthorityPct") authorityShare = c.value;
    if (!c.token) continue;
    const f = (facts[c.token] ??= {});
    if (c.rule === "maxTop10Pct") f.top10Pct = c.value;
    else if (c.rule === "maxExitCostPct") f.exitCostPct = c.value;
    else if (c.rule === "minLiquidityUsd") f.liquidityUsd = c.value;
    else if (c.rule === "minTokenAgeDays") f.ageDays = c.value;
  }
  return { facts, authorityShare };
}
