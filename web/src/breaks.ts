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
    case "before": return `Over since before ${d}`;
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
