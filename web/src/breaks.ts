import { isMinRule } from "./copy";
import { dateLabel } from "./format";
import type { Break, Review, RuleKey } from "./types";

const HABITS = new Set<RuleKey>(["maxSwapsPerWeek", "maxTradeUsd", "maxBuyAfterRisePct"]);
const day = (r: Review, ts: number) => (ts === r.dayTs[r.dayTs.length - 1] ? "today" : dateLabel(ts));

/** A few words for a list row: when it started and what did it. */
export function causeShort(r: Review, b: Break): string | null {
  const d = day(r, b.ts);
  const since = d === "today" ? "Since today" : `Since ${d}`;
  switch (b.cause) {
    case "price": return `${since}, from a price move`;
    case "trade": return `${since}, from your ${HABITS.has(b.rule) ? "trading" : "trade"}`;
    case "transfer": return `${since}, from a transfer`;
    case "mixed": return `${since}, from trades and transfers`;
    case "rule": return `${since}, after you tightened it`;
    case "before": return `${isMinRule(b.rule) ? "Under" : "Over"} since before ${d}`;
    default: return null;
  }
}

/** The whole answer to "did the market do this, or did I?" */
export function causeSentence(b: Break): string {
  switch (b.cause) {
    case "price": return `The price did this. Holding still would have broken it too.${b.alsoTraded ? " You also traded it that day." : ""}`;
    case "trade": return HABITS.has(b.rule) ? "Your trading did this." : "Your trade did this. The price alone would not have.";
    case "transfer": return "A transfer in or out did this.";
    case "mixed": return "It took your trades and a transfer together.";
    case "rule": return "You tightened the limit, and your wallet was already past it.";
    case "before": return "It was already past the limit when this history starts.";
    default: return "Phron cannot tell what started it.";
  }
}

/** The break that is still running for a rule (and token), if any. */
export function openBreak(r: Review, rule: RuleKey, token?: string): Break | undefined {
  return r.breaks?.find((b) => b.open && b.rule === rule && (b.token ?? undefined) === token);
}

/** Runs that started inside a review week, newest first. The newest week runs to today, like the rest of its review. */
export function breaksInWeek(r: Review, weekIdx: number): Break[] {
  const w = r.weeks[weekIdx];
  const latest = weekIdx === r.weeks.length - 1;
  return (r.breaks ?? []).filter((b) => b.cause !== "before" && b.cause != null && b.ts >= w.startTs && (latest || b.ts < w.endTs));
}

/** Rule names as a sentence needs them. */
const CAUSE_WORDS: Record<string, string> = {
  price: "from price moves",
  trade: "from your trades",
  transfer: "from transfers",
  mixed: "from trades and transfers together",
  rule: "after you tightened it",
};

/**
 * The rule that keeps breaking: it started a run of broken days on at least two separate days in this history.
 * A cause is named only when more than half of those days share it.
 */
export function recurringBreak(r: Review): { rule: RuleKey; times: number; how: string | null } | null {
  const byRule = new Map<RuleKey, Map<number, string>>();
  for (const b of r.breaks ?? []) {
    if (b.cause == null || b.cause === "before") continue;
    const days = byRule.get(b.rule) ?? new Map<number, string>();
    days.set(b.ts, b.cause); // several tokens breaking on one day count once
    byRule.set(b.rule, days);
  }
  let best: { rule: RuleKey; days: Map<number, string> } | null = null;
  for (const [rule, days] of byRule) {
    if (days.size >= 2 && (!best || days.size > best.days.size)) best = { rule, days };
  }
  if (!best) return null;
  const counts = new Map<string, number>();
  for (const c of best.days.values()) counts.set(c, (counts.get(c) ?? 0) + 1);
  const [cause, n] = [...counts].sort((a, b) => b[1] - a[1])[0];
  const words = n * 2 > best.days.size ? CAUSE_WORDS[cause] : null;
  const how = words == null ? null : HABITS.has(best.rule) && cause === "trade" ? "from your trading" : words;
  return { rule: best.rule, times: best.days.size, how: how && (n === best.days.size ? `every time ${how}` : `usually ${how}`) };
}
