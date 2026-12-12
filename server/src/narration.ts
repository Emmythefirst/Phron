import Anthropic from "@anthropic-ai/sdk";
import { checkNumbers } from "./engine/numberCheck.ts";
import { knownRuleDays } from "./engine/rules.ts";
import { resilientFetch } from "./data/net.ts";
import type { Review } from "./review.ts";

const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** The only data the writer ever sees. Every number a sentence may use is in here. */
export interface NarrationFacts {
  /** first and last day the week covers, both inclusive, written the way a person says them: "Dec 4" */
  week: { start: string; end: string };
  /** rule-days kept out of the rule-days that could be checked in the last 7 days (the same "X of Y" shown on Home) */
  ruleDaysKept: number;
  ruleDaysChecked: number;
  /** what the priced holdings gained or lost, with money added or taken out already removed */
  performanceUsd: number;
  swapsThisWeek: number;
  depositsOrWithdrawals: number;
  unpricedTokens: number;
}

export function factsForLastWeek(r: Review): NarrationFacts {
  const w = r.weeks[r.weeks.length - 1];
  const x = w.result;
  const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return {
    // endTs is the midnight that closes the week, so the last day it covers is the day before
    week: { start: day(w.startTs), end: day(w.endTs - 1) },
    ruleDaysKept: r.rings.kept, ruleDaysChecked: knownRuleDays(r.rings),
    performanceUsd: round(x.performanceUsd),
    swapsThisWeek: w.swaps, depositsOrWithdrawals: w.flows, unpricedTokens: x.unpriced.length,
  };
}

/** Money as people read it: a minus sign, a dollar sign, thousands separators and two decimals. */
const usd = (n: number) => (n < 0 ? "-" : "") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Deterministic fallback: short plain sentences built straight from the facts. The money first, then the rules. */
export function templateNarration(f: NarrationFacts): string {
  const p = f.performanceUsd;
  const parts = [
    (Math.abs(p) < 0.005 ? "Your holdings did not move" : "Your holdings " + (p > 0 ? "gained " : "lost ") + usd(Math.abs(p))) + " between " + f.week.start + " and " + f.week.end + ", not counting money you added or took out.",
    f.swapsThisWeek === 0 ? "You made no swaps." : "You made " + f.swapsThisWeek + (f.swapsThisWeek === 1 ? " swap." : " swaps."),
    f.ruleDaysChecked > 0
      ? "You kept " + f.ruleDaysKept + " of " + f.ruleDaysChecked + " rule-days over the last 7 days."
      : "There are not enough checked days yet to count rule-days.",
  ];
  if (f.unpricedTokens > 0) parts.push(f.unpricedTokens + (f.unpricedTokens === 1 ? " token could not be priced and is left out." : " tokens could not be priced and are left out."));
  parts.push("This is information about your own wallet, not financial advice.");
  return parts.join(" ");
}

const SYSTEM = `You write the short weekly check-up note for Phron, an app for people who are new to crypto. Phron's idea: people set their own rules for their wallet, and Phron counts the days they kept them.
You receive a JSON object of already-verified facts. Write 2 to 3 plain-English sentences, under 60 words before the closing line.
Order: first what the holdings gained or lost this week (performanceUsd: negative is a loss), saying that money added or taken out is not counted. Then, in one sentence, how the person did against their own rules (ruleDaysKept of ruleDaysChecked).
Hard rules:
- Say "rule-days", never "rules". A rule-day is one ring kept inside the person's own limits on one day.
- Use only numbers that appear in the JSON. Never calculate, add, round differently or invent a number. Write dollar figures with two decimals and a comma for thousands, like $1,390.98.
- Sentence one is exactly "Your holdings gained $X this week, not counting money you added or took out." using "lost" when performanceUsd is negative. If it is 0, "Your holdings did not move this week."
- The rules sentence is exactly "You kept X of Y rule-days in the last 7 days."
- Write dates as they appear in week, like "Dec 4". Do not mention anything the JSON does not contain.
- Describe what happened. Never tell them what to buy, sell or hold.
- Never use the words "safe", "should", "mistake", "recommend" or "guarantee".
- Do not say whether trading beat holding, or why the wallet moved. The page shows that and you are not given the facts for it.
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
  // the number check compares sizes, not signs, so a loss written as a gain has to be caught here
  if (facts.performanceUsd < 0 && /\b(gain(?:ed|s)?|grew|rose)\b/i.test(text)) return "wrong direction";
  if (facts.performanceUsd > 0 && /\b(lost|loss|fell|dropped)\b/i.test(text)) return "wrong direction";
  return null;
}

export async function narrate(facts: NarrationFacts, client?: Pick<Anthropic, "messages">): Promise<NarrationResult> {
  const fallback = (reason: string): NarrationResult => ({ text: templateNarration(facts), source: "template", fallbackReason: reason });
  const c = client ?? (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN ? new Anthropic({ fetch: resilientFetch as unknown as typeof fetch }) : null); // same DNS-safe fetch as CoinGecko: this machine class has flaky name lookups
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
