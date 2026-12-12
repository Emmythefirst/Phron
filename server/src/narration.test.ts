import { describe, expect, it } from "vitest";
import { NarrationFacts, narrate, templateNarration, validateNarration } from "./narration.ts";

const facts: NarrationFacts = {
  week: { start: "Dec 3", end: "Dec 9" },
  ruleDaysKept: 12, ruleDaysChecked: 15,
  performanceUsd: -1240.5,
  swapsThisWeek: 2, depositsOrWithdrawals: 0, unpricedTokens: 1,
};

const fake = (text: string, stop = "end_turn") => ({ messages: { create: async () => ({ stop_reason: stop, content: [{ type: "text", text }] }) } }) as any;

describe("narration", () => {
  it("the template passes its own validation", () => {
    expect(validateNarration(templateNarration(facts), facts)).toBeNull();
  });
  it("leads with what the holdings did and writes money with thousands separators", () => {
    const t = templateNarration(facts);
    expect(t.startsWith("Your holdings lost $1,240.50")).toBe(true);
    expect(t).toContain("You kept 12 of 15 rule-days");
    expect(t).not.toContain("$1240");
  });
  it("accepts a faithful model note", async () => {
    const t = "Your holdings lost $1,240.50 this week, not counting money you added or took out. You kept 12 of 15 rule-days in the last 7 days. This is information about your own wallet, not financial advice.";
    const r = await narrate(facts, fake(t));
    expect(r.source).toBe("claude");
    expect(r.text).toBe(t);
  });
  it("rejects a loss written as a gain", () => {
    expect(validateNarration("Your holdings gained $1,240.50 this week.", facts)).toBe("wrong direction");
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
