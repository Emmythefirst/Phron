import Anthropic from "@anthropic-ai/sdk";
import { checkNumbers } from "./engine/numberCheck.ts";
import type { Review } from "./review.ts";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** The only data the writer ever sees. Every number a sentence may use is in here. */
export interface NarrationFacts {
  week: { start: string; end: string };
  startValueUsd: number;
  endValueUsd: number;
  performanceUsd: number;
  marketEffectUsd: number;
  tradingEffectNetUsd: number;
  executionCostUsd: number;
  lockedInUsd: number;
  onPaperUsd: number;
  swapsThisWeek: number;
  depositsOrWithdrawals: number;
  unpricedTokens: number;
  rulesKept: number;
  rulesTotal: number;
  observations: { text: string }[];
}

export function factsForLastWeek(r: Review): NarrationFacts {
  const w = r.weeks[r.weeks.length - 1];
  const x = w.result;
  const iso = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
  return {
    week: { start: iso(w.startTs), end: iso(w.endTs) },
    startValueUsd: round(x.startValueUsd), endValueUsd: round(x.endValueUsd), performanceUsd: round(x.performanceUsd),
    marketEffectUsd: round(x.marketEffectUsd), tradingEffectNetUsd: round(x.tradingEffectNetUsd), executionCostUsd: round(x.executionCostUsd),
    lockedInUsd: round(w.pnl.lockedInUsd), onPaperUsd: round(w.pnl.onPaperUsd),
    swapsThisWeek: w.swaps, depositsOrWithdrawals: w.flows, unpricedTokens: x.unpriced.length,
    rulesKept: r.rings.kept, rulesTotal: r.rings.total,
    observations: r.observations.slice(0, 3).map((o) => ({ text: o.text })),
  };
}

const usd = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;

/** Deterministic fallback: plain sentences built straight from the facts. */
export function templateNarration(f: NarrationFacts): string {
  const parts = [
    `From ${f.week.start} to ${f.week.end}, the priced part of your wallet went from ${usd(f.startValueUsd)} to ${usd(f.endValueUsd)}, after leaving out deposits and withdrawals (${usd(f.performanceUsd)} change).`,
    f.swapsThisWeek === 0
      ? `You made no swaps this week, so the whole change came from market prices (${usd(f.marketEffectUsd)}).`
      : `Market prices moved what you already held by ${usd(f.marketEffectUsd)}; your own ${f.swapsThisWeek} swap${f.swapsThisWeek === 1 ? "" : "s"} added ${usd(f.tradingEffectNetUsd)} compared with simply holding (hindsight, using end-of-week prices), of which ${usd(f.executionCostUsd)} went on swap costs.`,
    `Of this week's change, ${usd(f.lockedInUsd)} is locked in from sells and ${usd(f.onPaperUsd)} is still on paper.`,
    `You kept ${f.rulesKept} of ${f.rulesTotal} rule-days over the last 7 days.`,
    ...f.observations.map((o) => o.text),
  ];
  if (f.unpricedTokens > 0) parts.push(`${f.unpricedTokens} token${f.unpricedTokens === 1 ? "" : "s"} could not be priced and ${f.unpricedTokens === 1 ? "is" : "are"} left out of these figures.`);
  parts.push("This is information about your own wallet, not financial advice.");
  return parts.join(" ");
}

const SYSTEM = `You write the short weekly wallet check-up note for Phron, an app for people who are new to crypto.
You receive a JSON object of already-verified facts. Rewrite them as 3 to 5 plain-English sentences (under 120 words).
Hard rules:
- Use only numbers that appear in the JSON. Never calculate, add, round differently or invent a number. Write dollar figures with two decimals.
- Describe what happened and how the wallet compared with the person's own rules. Never tell them what to buy, sell or hold.
- Never use the words "safe", "should", "mistake", "recommend" or "guarantee".
- If you mention the comparison with holding, say it is hindsight using end-of-week prices.
- End with: "This is information about your own wallet, not financial advice."
Output only the note text.`;

const BANNED = /\b(safe|should|mistake|recommend(?:ed|s)?|guarantee[ds]?)\b/i;
const ALLOWED_SMALL = [0, 1, 2, 3, 4, 5, 6, 7, 8]; // "7 days", "3 swaps", "8 weeks"

export interface NarrationResult {
  text: string;
  source: "claude" | "template";
  /** why the fallback was used, if it was */
  fallbackReason?: string;
}

/** Check an output the same way for every writer: numbers must come from the facts and no advice words. */
export function validateNarration(text: string, facts: NarrationFacts): string | null {
  if (!text.trim()) return "empty output";
  if (BANNED.test(text)) return "banned wording";
  const n = checkNumbers(text, facts, ALLOWED_SMALL);
  if (!n.ok) return `numbers not in the facts: ${n.unknown.join(", ")}`;
  return null;
}

export async function narrate(facts: NarrationFacts, client?: Pick<Anthropic, "messages">): Promise<NarrationResult> {
  const fallback = (reason: string): NarrationResult => ({ text: templateNarration(facts), source: "template", fallbackReason: reason });
  const c = client ?? (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? new Anthropic() : null);
  if (!c) return fallback("no Anthropic credentials configured");
  try {
    const res = await c.messages.create({
      model: process.env.NARRATION_MODEL ?? "claude-haiku-5-5",
      max_tokens: 1000,
      system: SYSTEM,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: JSON.stringify(facts) }],
    });
    if (res.stop_reason === "refusal") return fallback("model declined");
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    const bad = validateNarration(text, facts);
    return bad ? fallback(bad) : { text, source: "claude" };
  } catch (e) {
    return fallback(e instanceof Anthropic.APIError ? `API error ${e.status}` : "request failed");
  }
}
