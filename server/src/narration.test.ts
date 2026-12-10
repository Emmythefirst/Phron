import { describe, expect, it } from "vitest";
import { NarrationFacts, narrate, templateNarration, validateNarration } from "./narration.ts";

const facts: NarrationFacts = {
  week: { start: "2026-12-03", end: "2026-12-10" },
  startValueUsd: 250, endValueUsd: 240.5, performanceUsd: -9.5, marketEffectUsd: -12, tradingEffectNetUsd: 2.5, executionCostUsd: 0.4,
  lockedInUsd: 1.2, onPaperUsd: -10.7, swapsThisWeek: 2, depositsOrWithdrawals: 0, unpricedTokens: 1, rulesKept: 12, rulesTotal: 21,
  observations: [{ text: "WENX is 99.8% of your wallet. Your rule is 20.0%." }],
};

const fake = (text: string, stop = "end_turn") => ({ messages: { create: async () => ({ stop_reason: stop, content: [{ type: "text", text }] }) } }) as any;

describe("narration", () => {
  it("the template passes its own validation", () => {
    expect(validateNarration(templateNarration(facts), facts)).toBeNull();
  });
  it("accepts a faithful model note", async () => {
    const t = "Your wallet moved from $250.00 to $240.50 this week. Market prices took $12.00 off, while your 2 swaps added $2.50 versus holding (hindsight). This is information about your own wallet, not financial advice.";
    const r = await narrate(facts, fake(t));
    expect(r.source).toBe("claude");
    expect(r.text).toBe(t);
  });
  it("falls back when the model invents a number", async () => {
    const r = await narrate(facts, fake("You gained $999.00 this week."));
    expect(r.source).toBe("template");
    expect(r.fallbackReason).toMatch(/numbers not in the facts/);
  });
  it("falls back on advice wording, refusal, empty output and API errors", async () => {
    expect((await narrate(facts, fake("You should sell your tokens."))).fallbackReason).toBe("banned wording");
    expect((await narrate(facts, fake("hi", "refusal"))).fallbackReason).toBe("model declined");
    expect((await narrate(facts, fake("   "))).fallbackReason).toBe("empty output");
    const boom = { messages: { create: async () => { throw new Error("network"); } } } as any;
    expect((await narrate(facts, boom)).source).toBe("template");
  });
});
