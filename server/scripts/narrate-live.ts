// Live check of the Claude narration path (uses ANTHROPIC_API_KEY from server/.env, never prints it).
import "../src/data/client.ts";
import { buildReview } from "../src/review.ts";
import { factsForLastWeek, narrate } from "../src/narration.ts";

const addr = process.argv[2] ?? "6RLAFxADqA74R1JKBp4Nc1sJEZuyPLCpTT9JRvpaWAWE";
const facts = factsForLastWeek(await buildReview(addr));
const t0 = Date.now();
const r = await narrate(facts);
console.log(`source=${r.source} model=${process.env.NARRATION_MODEL ?? "claude-haiku-5-5"} ${Date.now() - t0}ms ${r.fallbackReason ? "fallback: " + r.fallbackReason : ""}`);
console.log(r.text);
