import { MINUS, RULE_RING, pct, usd } from "./format";
import type { Holding, Review, Ring, RuleCheck, RuleKey } from "./types";

export const RULE_LABEL: Record<RuleKey, { name: string; help: string; unit: "%" | "days" }> = {
  maxSingleTokenPct: { name: "Biggest single token", help: "Largest share of your wallet any one token may take", unit: "%" },
  minUsdcPct: { name: "USDC floor", help: "At least this much of your wallet stays in USDC", unit: "%" },
  minTokenAgeDays: { name: "Minimum token age", help: "How old a token's first pool must be, in days", unit: "days" },
  maxTop10Pct: { name: "Top-10 holders", help: "Most of a token's supply the top 10 wallets may own", unit: "%" },
  maxExitCostPct: { name: "Exit cost", help: "Most it may cost to sell a whole position", unit: "%" },
};
export const RULE_ORDER: RuleKey[] = ["maxSingleTokenPct", "minUsdcPct", "minTokenAgeDays", "maxTop10Pct", "maxExitCostPct"];

export function holdingOf(r: Review, mint?: string): Holding | undefined {
  return mint ? r.now.holdings.find((h) => h.token === mint) : undefined;
}
export const sym = (h?: Holding | null, fallback = "this token") => h?.symbol ?? fallback;

export interface Look {
  key: string;
  title: string;
  sub: string;
  ring: Ring;
  token?: string;
  tone: "bad" | "warn";
  to: string;
}

/** The breaches of today's check, in the person's own words and limits. */
export function needsALook(r: Review): Look[] {
  const out: Look[] = [];
  for (const c of r.today) {
    if (c.status !== "breach") continue;
    const h = holdingOf(r, c.token);
    const s = sym(h);
    const ring = RULE_RING[c.rule];
    const to = c.token ? `/token/${c.token}` : "/rules";
    const lim = c.limit ?? 0;
    const v = c.value ?? 0;
    let title = "", sub = "";
    switch (c.rule) {
      case "maxSingleTokenPct": title = `${s} is ${pct(v)} of your wallet`; sub = `Your limit is ${pct(lim, 0)}`; break;
      case "minUsdcPct": title = `USDC is ${pct(v)} of your wallet`; sub = `Your floor is ${pct(lim, 0)}`; break;
      case "maxTop10Pct": title = `${s} top-10 holders own ${pct(v, 0)}`; sub = `Your limit is ${pct(lim, 0)}. An observed fact, not a rating`; break;
      case "minTokenAgeDays": title = `${s} is ${Math.round(v)} days old`; sub = `You asked for at least ${lim} days`; break;
      case "maxExitCostPct":
        if (h?.exits.every((e) => e.status === "no_route")) { title = `No route to sell ${s} was found`; sub = "Paper value is not exit value"; }
        else { title = `${s} exit cost is ${pct(v)}`; sub = `Your limit is ${pct(lim, 0)}`; }
        break;
    }
    out.push({ key: `${c.rule}:${c.token ?? ""}`, title, sub, ring, token: c.token, tone: ring === "allocation" ? "bad" : "warn", to });
  }
  const order: Record<Ring, number> = { allocation: 0, exitReady: 1, exposure: 2 };
  return out.sort((a, b) => order[a.ring] - order[b.ring]);
}

/** The token to point "See options" at: the largest holding that is over the single-token limit, else the largest non-stable. */
export const priced = (r: Review): Holding[] => r.now.holdings.filter((h) => h.paperUsd != null && h.priceUsd != null);

export function focusToken(r: Review): Holding | undefined {
  const over = r.today.filter((c) => c.status === "breach" && c.rule === "maxSingleTokenPct" && c.token).map((c) => holdingOf(r, c.token)!).filter((h) => h && h.paperUsd != null);
  if (over.length) return over.sort((a, b) => b.paperUsd - a.paperUsd)[0];
  return priced(r).filter((h) => h.kind === "other").sort((a, b) => b.paperUsd - a.paperUsd)[0];
}

export function exitFor(h: Holding, fraction: number) {
  return h.exits.find((e) => Math.abs(e.fraction - fraction) < 1e-6);
}

export function signedUsd(n: number) { return usd(n, { sign: true }); }
export const money = (n: number) => (n < 0 ? `${MINUS}${usd(Math.abs(n))}` : usd(n));

/** Lower-case the first word of a rule name for use mid-sentence, but keep acronyms such as USDC intact. */
const midSentence = (n: string) => n.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

export function eventText(r: Review, e: Review["events"][number]): { title: string; sub?: string; bad?: boolean; badge?: { tone: "bad" | "ok"; text: string } } {
  const h = holdingOf(r, e.token);
  const s = e.symbol ?? sym(h, "A token");
  const rule = e.rule ? RULE_LABEL[e.rule] : null;
  const ringName = e.rule ? { allocation: "Allocation", exposure: "Exposure", exitReady: "Exit-ready" }[RULE_RING[e.rule]] : "";
  if (e.type === "swap") {
    const inUsd = e.values.inUsd ?? 0;
    return { title: `Swapped ${usd(inUsd)} of ${s} for ${e.symbolOut ?? "another token"}`, sub: "Trade found in your wallet history" };
  }
  if (e.type === "rule_broken") return { title: `Your ${midSentence(rule?.name ?? "rule")} rule was crossed`, bad: true, badge: { tone: "bad", text: `${ringName} broken` } };
  if (e.type === "rule_back_within") return { title: `Your ${midSentence(rule?.name ?? "rule")} rule is back within its limit`, badge: { tone: "ok", text: `${ringName} kept` } };
  if (e.type === "deposit") return { title: `Added ${usd(e.values.usd ?? 0)}`, sub: "Deposit, not counted as performance" };
  if (e.type === "withdrawal") return { title: `Withdrew ${usd(e.values.usd ?? 0)}`, sub: "Withdrawal, not counted as performance" };
  return { title: e.type.replace(/_/g, " ") };
}

export function isBreach(c: RuleCheck) { return c.status === "breach"; }

/** "A, B, C and 12 more": long lists of token names stay readable in a sentence. */
export function nameList(names: string[], max = 3): string {
  if (names.length <= max) return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "";
  return `${names.slice(0, max).join(", ")} and ${names.length - max} more`;
}
