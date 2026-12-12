/**
 * The words of the weekly email. The app's preview asks for the same thing, so what the screen shows is what gets sent.
 * Every figure comes from the review; nothing here is written by a model.
 */
import { Rules, knownRuleDays } from "./engine/rules.ts";
import type { BreakView, Review } from "./review.ts";

/** The same short rule names the app uses. */
const NAME: Record<keyof Rules, string> = {
  maxSingleTokenPct: "Biggest single token",
  minUsdcPct: "Stablecoin floor",
  minTokenAgeDays: "Minimum token age",
  maxTop10Pct: "Top-10 holders",
  maxExitCostPct: "Exit cost",
  maxSwapsPerWeek: "Swaps a week",
  maxTradeUsd: "Biggest single trade",
  maxBuyAfterRisePct: "No buying a pump",
  maxTokenCount: "Tokens held",
  maxLongTailPct: "Long-tail total",
  minSolReserve: "SOL for fees",
  minLiquidityUsd: "Token liquidity",
  maxAuthorityPct: "Creator control",
};
const HABIT = new Set<keyof Rules>(["maxSwapsPerWeek", "maxTradeUsd", "maxBuyAfterRisePct"]);
const MAX_STARTED = 4;

export interface WeeklySummary {
  headline: string;
  /** breaks that began this week and why, newest first */
  started: string[];
  /** how many more began than are listed */
  more: number;
  worth: string;
}

function why(b: BreakView): string {
  switch (b.cause) {
    case "price": return b.alsoTraded ? "the price did this, though you also traded it that day" : "the price did this";
    case "trade": return HABIT.has(b.rule) ? "your trading did this" : "your trade did this";
    case "transfer": return "a transfer did this";
    case "mixed": return "your trades and a transfer together did this";
    case "rule": return "you tightened the limit";
    default: return "";
  }
}

const usd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const day = (ts: number) => new Date(ts * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function weeklySummary(r: Review): WeeklySummary {
  const of = knownRuleDays(r.rings);
  const from = r.weeks[r.weeks.length - 1]?.startTs ?? 0;
  const fresh = r.breaks.filter((b) => b.cause != null && b.cause !== "before" && b.ts >= from);
  // count rules, not token-by-token checks, so five tokens breaking one rule reads as one thing, as it does on Home
  const over = new Set(r.today.filter((c) => c.status === "breach").map((c) => c.rule)).size;
  return {
    headline: of > 0 ? `${r.rings.kept} of ${of} rule-days kept this week.` : "Not enough checked days yet to count rule-days.",
    started: fresh.slice(0, MAX_STARTED).map((b) => `${NAME[b.rule]}${b.symbol ? `, ${b.symbol}` : ""} (${day(b.ts)}): ${why(b)}.`),
    more: Math.max(0, fresh.length - MAX_STARTED),
    worth: `Your wallet is worth ${usd(r.now.totalUsd)}. ${over > 0 ? `${over} of your rules ${over === 1 ? "is" : "are"} broken today.` : "Everything is within your limits today."}`,
  };
}
