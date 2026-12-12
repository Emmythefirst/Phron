import { Rules, RuleCheck } from "./rules.ts";

export type DayStatus = "ok" | "breach" | "unknown";

/** Worst status across all checks of one rule on one day: breach > ok > unknown. */
export function dayStatus(checks: RuleCheck[], rule: keyof Rules): DayStatus {
  const cs = checks.filter((c) => c.rule === rule);
  if (cs.some((c) => c.status === "breach")) return "breach";
  if (cs.some((c) => c.status === "ok")) return "ok";
  return "unknown";
}

/**
 * Rules that describe where the wallet stands, so two days can be compared. A token's age only counts up, and
 * the single-trade and pump rules describe one day's event, so for those "a week ago" says nothing.
 */
const COMPARABLE = new Set<keyof Rules>([
  "maxSingleTokenPct", "minUsdcPct", "maxTop10Pct", "maxExitCostPct", "maxSwapsPerWeek",
  "maxTokenCount", "maxLongTailPct", "minSolReserve", "minLiquidityUsd", "maxAuthorityPct",
]);
/** the rules engine records "no route to sell" as a 100% exit cost: not a real figure to show anyone */
const noRoute = (c: RuleCheck) => c.rule === "maxExitCostPct" && c.value === 100;

/** Adds `weekAgo` to today's broken checks, matched by rule and token. Missing or unknown stays absent, never guessed. */
export function withWeekAgo(today: RuleCheck[], then: RuleCheck[]): RuleCheck[] {
  return today.map((c) => {
    if (c.status !== "breach" || !COMPARABLE.has(c.rule) || noRoute(c)) return c;
    const old = then.find((x) => x.rule === c.rule && x.token === c.token);
    if (old?.value == null || noRoute(old)) return c;
    return { ...c, weekAgo: old.value };
  });
}

export interface RuleHistory {
  rule: keyof Rules;
  /** oldest first; last entry is today */
  days: DayStatus[];
  breachDays: number;
  evaluatedDays: number;
}

export function ruleHistories(daily: RuleCheck[][], rules: Rules): RuleHistory[] {
  const out: RuleHistory[] = [];
  for (const rule of Object.keys(rules) as (keyof Rules)[]) {
    if (rules[rule] == null) continue;
    const days = daily.map((d) => dayStatus(d, rule));
    out.push({
      rule, days,
      breachDays: days.filter((s) => s === "breach").length,
      evaluatedDays: days.filter((s) => s !== "unknown").length,
    });
  }
  return out;
}

/** What a few candidate limits would have meant over the observed days (never a recommendation). */
export interface LimitSuggestion {
  rule: "maxSingleTokenPct";
  candidates: { limitPct: number; breachDays: number; ofDays: number }[];
  currentLimitPct: number | null;
}

export function suggestSingleTokenLimits(maxSharePerDay: number[], current: number | null): LimitSuggestion {
  const candidates = [10, 20, 35, 50].map((limitPct) => ({
    limitPct,
    breachDays: maxSharePerDay.filter((s) => s > limitPct).length,
    ofDays: maxSharePerDay.length,
  }));
  return { rule: "maxSingleTokenPct", candidates, currentLimitPct: current };
}

// ---------- observation card ----------

export interface ObservationInput {
  holdings: {
    token: string; symbol: string | null; kind: "sol" | "stable" | "other"; paperUsd: number | null; sharePct: number | null;
    priceStaleDays: number | null; exitStatus: "ok" | "no_route" | "error" | "none"; exitCostPct: number | null; top10Pct: number | null;
  }[];
  today: RuleCheck[];
  rules: Rules;
}

export interface Observation {
  kind: "no_route" | "allocation" | "stale_price" | "exposure" | "exit_cost" | "usdc_floor" | "all_kept";
  token?: string;
  symbol?: string | null;
  rule?: keyof Rules;
  /** every number used in `text` is in here */
  values: Record<string, number>;
  text: string;
}

const money = (n: number) => `$${n.toFixed(2)}`;
const pct = (n: number) => `${n.toFixed(1)}%`;
const name = (h: { symbol: string | null; token: string }) => h.symbol ?? `${h.token.slice(0, 4)}…`;

/** Ranked, deterministic observations. Wording: observed facts and the person's own rule, never advice. */
export function observations(input: ObservationInput): Observation[] {
  const out: Observation[] = [];
  const longTail = input.holdings.filter((h) => h.kind === "other" && (h.paperUsd ?? 0) >= 1);

  for (const h of longTail) {
    if (h.exitStatus === "no_route")
      out.push({
        kind: "no_route", token: h.token, symbol: h.symbol, values: { paperUsd: h.paperUsd! },
        text: `${name(h)} shows ${money(h.paperUsd!)} on paper, but no route to sell it was found right now. Paper value is not exit value.`,
      });
  }
  for (const c of input.today.filter((c) => c.rule === "maxSingleTokenPct" && c.status === "breach")) {
    const h = input.holdings.find((x) => x.token === c.token);
    out.push({
      kind: "allocation", token: c.token, symbol: h?.symbol ?? null, rule: c.rule, values: { sharePct: c.value!, limitPct: c.limit },
      text: `${h ? name(h) : "A token"} is ${pct(c.value!)} of your wallet. Your rule is ${pct(c.limit)}.`,
    });
  }
  for (const h of longTail) {
    if (h.priceStaleDays != null && h.priceStaleDays >= 30)
      out.push({
        kind: "stale_price", token: h.token, symbol: h.symbol, values: { staleDays: h.priceStaleDays, paperUsd: h.paperUsd! },
        text: `${name(h)} has not traded for ${h.priceStaleDays} days, so its ${money(h.paperUsd!)} value is the last known price, not a current one.`,
      });
  }
  for (const c of input.today.filter((c) => c.rule === "maxTop10Pct" && c.status === "breach")) {
    const h = input.holdings.find((x) => x.token === c.token);
    out.push({
      kind: "exposure", token: c.token, symbol: h?.symbol ?? null, rule: c.rule, values: { top10Pct: c.value!, limitPct: c.limit },
      text: `The top 10 holders of ${h ? name(h) : "this token"} own ${pct(c.value!)} of the supply. Your rule is ${pct(c.limit)}. This is an observed indicator, not a safety rating.`,
    });
  }
  for (const c of input.today.filter((c) => c.rule === "maxExitCostPct" && c.status === "breach" && c.value !== 100)) {
    const h = input.holdings.find((x) => x.token === c.token);
    out.push({
      kind: "exit_cost", token: c.token, symbol: h?.symbol ?? null, rule: c.rule, values: { exitCostPct: c.value!, limitPct: c.limit },
      text: `Selling all of ${h ? name(h) : "this token"} would cost about ${pct(c.value!)} against paper value. Your rule is ${pct(c.limit)}.`,
    });
  }
  const usdc = input.today.find((c) => c.rule === "minUsdcPct" && c.status === "breach");
  if (usdc) out.push({ kind: "usdc_floor", rule: usdc.rule, values: { usdcPct: usdc.value!, limitPct: usdc.limit }, text: `Stablecoins are ${pct(usdc.value!)} of your wallet. Your rule is at least ${pct(usdc.limit)}.` });

  if (!out.length) out.push({ kind: "all_kept", values: {}, text: "Every rule you set is being kept today." });
  return out;
}

// ---------- timeline ----------

export interface TimelineEvent {
  ts: number;
  type: "swap" | "deposit" | "withdrawal" | "rule_broken" | "rule_back_within";
  rule?: keyof Rules;
  token?: string;
  symbol?: string | null;
  /** swaps only: the token received */
  tokenOut?: string;
  symbolOut?: string | null;
  values: Record<string, number>;
  evidenceTx: string[];
}

/** Turn consecutive daily statuses into broken / back-within events. dayTs aligns with histories' days. */
export function ruleTransitionEvents(histories: RuleHistory[], dayTs: number[]): TimelineEvent[] {
  const ev: TimelineEvent[] = [];
  for (const h of histories) {
    let prev: DayStatus = "unknown";
    h.days.forEach((s, i) => {
      if (s === "breach" && prev !== "breach") ev.push({ ts: dayTs[i], type: "rule_broken", rule: h.rule, values: {}, evidenceTx: [] });
      if (s === "ok" && prev === "breach") ev.push({ ts: dayTs[i], type: "rule_back_within", rule: h.rule, values: {}, evidenceTx: [] });
      if (s !== "unknown") prev = s;
    });
  }
  return ev;
}
