import { MINUS, RULE_RING, pct, usd } from "./format";
import type { Holding, Review, Ring, RuleCheck, RuleKey } from "./types";

export type RuleUnit = "%" | "days" | "swaps" | "$" | "tokens" | "SOL";
export const RULE_LABEL: Record<RuleKey, { name: string; help: string; unit: RuleUnit }> = {
  maxSingleTokenPct: { name: "Biggest single token", help: "Largest share of your wallet any one token may take", unit: "%" },
  minUsdcPct: { name: "Stablecoin floor", help: "At least this much of your wallet stays in USDC or USDT", unit: "%" },
  minTokenAgeDays: { name: "Minimum token age", help: "How old a token's first pool must be, in days", unit: "days" },
  maxTop10Pct: { name: "Top-10 holders", help: "Most of a token's supply the top 10 wallets may own", unit: "%" },
  maxExitCostPct: { name: "Exit cost", help: "Most it may cost to sell a whole position", unit: "%" },
  maxSwapsPerWeek: { name: "Swaps a week", help: "The most swaps you allow yourself in any seven days", unit: "swaps" },
  maxTradeUsd: { name: "Biggest single trade", help: "The largest swap you allow yourself in a day", unit: "$" },
  maxBuyAfterRisePct: { name: "No buying a pump", help: "Do not buy a token that rose more than this the day before", unit: "%" },
  maxTokenCount: { name: "Tokens held", help: "The most long-tail tokens, worth at least a dollar each, you hold at once", unit: "tokens" },
  maxLongTailPct: { name: "Long-tail total", help: "The most of your wallet that may sit in long-tail tokens in all", unit: "%" },
  minSolReserve: { name: "SOL for fees", help: "At least this much SOL kept so you can always act", unit: "SOL" },
  minLiquidityUsd: { name: "Token liquidity", help: "Each token's biggest pool must hold at least this many dollars", unit: "$" },
  maxAuthorityPct: { name: "Creator control", help: "The most of your wallet in tokens whose creator can still mint or freeze", unit: "%" },
};
/** The longer "why", shown when the pointer rests on a rule. Plain words, facts only, never what to do. */
export const RULE_WHY: Record<RuleKey, string> = {
  maxSingleTokenPct: "If one token is most of your wallet, its price is your price. SOL and stablecoins do not count toward this.",
  minUsdcPct: "Stablecoins aim to stay worth about $1, so this is your set-aside cash. USDC and USDT count together.",
  minTokenAgeDays: "A brand-new token has no record yet. This counts the days since its first trading pool opened.",
  maxTop10Pct: "When a few wallets own most of a token, one of them selling can move the price a long way.",
  maxExitCostPct: "A listed value is not what you get when you sell. This compares a real sell quote with it. No route counts as broken.",
  maxSwapsPerWeek: "Each swap costs something. This counts your swaps in the last seven days.",
  maxTradeUsd: "Caps how much you move in one go.",
  maxBuyAfterRisePct: "Flags a buy made right after a sharp jump, using the day before's prices.",
  maxTokenCount: "The more small tokens you hold, the harder each is to follow.",
  maxLongTailPct: "Counts all your tokens other than SOL and stablecoins together.",
  minSolReserve: "Every transaction on Solana needs a little SOL. With none, you cannot sell or move anything.",
  minLiquidityUsd: "The pool is the money available to buy a token from you. A small pool means a poor price when you sell.",
  maxAuthorityPct: "Some creators can still make more of a token, or freeze your balance. This limits how much you hold in those.",
};
export const CORE_RULES: RuleKey[] = ["maxSingleTokenPct", "minUsdcPct", "minTokenAgeDays", "maxTop10Pct", "maxExitCostPct"];
export const HABIT_RULES: RuleKey[] = ["maxSwapsPerWeek", "maxTradeUsd", "maxBuyAfterRisePct"];
/** How the Rules screen groups them. Presets only describe the five core rules; every other rule keeps your own setting. */
export const RULE_GROUPS: { title: string; note?: string; rules: RuleKey[] }[] = [
  { title: "What you hold", rules: ["maxSingleTokenPct", "maxLongTailPct", "maxTokenCount", "minUsdcPct", "minSolReserve"] },
  { title: "The tokens you hold", note: "Observed facts about each token, checked against your own limits. Never a safety rating.", rules: ["minTokenAgeDays", "maxTop10Pct", "minLiquidityUsd", "maxAuthorityPct", "maxExitCostPct"] },
  { title: "How you trade", note: "Habit rules look at what you do, not what you hold. They are off until you switch one on, and they add a fourth ring to Overview.", rules: HABIT_RULES },
];
export const RULE_ORDER: RuleKey[] = RULE_GROUPS.flatMap((g) => g.rules);

/** The largest value each rule accepts. These match the limits the server enforces. */
export const RULE_CAP: Record<RuleKey, number> = {
  maxSingleTokenPct: 100, minUsdcPct: 100, minTokenAgeDays: 3650, maxTop10Pct: 100, maxExitCostPct: 100,
  maxSwapsPerWeek: 200, maxTradeUsd: 10_000_000, maxBuyAfterRisePct: 10_000,
  maxTokenCount: 500, maxLongTailPct: 100, minSolReserve: 10_000, minLiquidityUsd: 1_000_000_000, maxAuthorityPct: 100,
};
/** Whole-number rules. */
export const RULE_INT: Partial<Record<RuleKey, boolean>> = { maxSwapsPerWeek: true, maxTokenCount: true };

/** "At least" rules fail when the value is too low; every other rule fails when it is too high. */
export const isMinRule = (k: RuleKey) => k === "minUsdcPct" || k === "minTokenAgeDays" || k === "minSolReserve" || k === "minLiquidityUsd";

/** A value in a rule's own unit: 20%, 7 days, 5 swaps, $250. */
export function fmtRule(k: RuleKey, v: number): string {
  const u = RULE_LABEL[k].unit;
  if (u === "%") return `${v < 10 && v % 1 ? v.toFixed(1) : Math.round(v)}%`;
  if (u === "days") return `${Math.round(v)} ${Math.round(v) === 1 ? "day" : "days"}`;
  if (u === "swaps") return `${Math.round(v)} ${Math.round(v) === 1 ? "swap" : "swaps"}`;
  if (u === "tokens") return `${Math.round(v)} ${Math.round(v) === 1 ? "token" : "tokens"}`;
  if (u === "SOL") return `${Number(v.toFixed(v < 1 ? 3 : 2))} SOL`;
  return usd(v);
}
/** "At most 20%", "At least 7 days", "At most 5 swaps". */
export const limitText = (k: RuleKey, v: number) => `${isMinRule(k) ? "At least" : "At most"} ${fmtRule(k, v)}`;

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
  rule: RuleKey;
  /** splits one rule into kinds that read differently: a token with no sell route is not a token that costs too much to sell */
  variant: string;
  limit: number | null;
  name: string;
  /** the one short figure shown beside the token when its row is opened inside a group */
  detail: string;
  /** where this figure stood a week ago, or null when that cannot be told */
  then: string | null;
}

/** A figure written the same way as in the row's title, so "now" and "a week ago" can be compared by eye. */
const shown = (k: RuleKey, v: number) => (RULE_LABEL[k].unit === "%" ? pct(v, k === "maxTop10Pct" ? 0 : 1) : fmtRule(k, v));

/** Plain fact, no arrow and no praise: a price move alone can shift the figure. */
export function weekAgoText(c: RuleCheck): string | null {
  if (c.value == null || c.weekAgo == null) return null;
  const then = shown(c.rule, c.weekAgo);
  return then === shown(c.rule, c.value) ? "It was the same a week ago." : `A week ago it was ${then}.`;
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
      case "minUsdcPct": title = `Stablecoins are ${pct(v)} of your wallet`; sub = `Your floor is ${pct(lim, 0)}`; break;
      case "maxTop10Pct": title = `${s} top-10 holders own ${pct(v, 0)}`; sub = `Your limit is ${pct(lim, 0)}. An observed fact, not a rating`; break;
      case "minTokenAgeDays": title = `${s} is ${Math.round(v)} days old`; sub = `You asked for at least ${lim} days`; break;
      case "maxExitCostPct":
        if (h?.exits.every((e) => e.status === "no_route")) { title = `No route to sell ${s} was found`; sub = "Paper value is not exit value"; }
        else { title = `${s} exit cost is ${pct(v)}`; sub = `Your limit is ${pct(lim, 0)}`; }
        break;
      case "maxSwapsPerWeek": title = `${Math.round(v)} swaps in the last 7 days`; sub = `Your cap is ${Math.round(lim)}`; break;
      case "maxTradeUsd": title = `A ${usd(v)} swap in the last day`; sub = `Your cap is ${usd(lim)}`; break;
      case "maxBuyAfterRisePct": title = `You bought a token that had risen ${pct(v, 0)} the day before`; sub = `Your limit is ${pct(lim, 0)}`; break;
      case "maxTokenCount": title = `You hold ${Math.round(v)} long-tail tokens`; sub = `Your cap is ${Math.round(lim)}`; break;
      case "maxLongTailPct": title = `${pct(v)} of your wallet is in long-tail tokens`; sub = `Your limit is ${pct(lim, 0)}`; break;
      case "minSolReserve": title = `Only ${fmtRule("minSolReserve", v)} left for fees`; sub = `You asked for at least ${fmtRule("minSolReserve", lim)}`; break;
      case "minLiquidityUsd": title = `${s} has ${usd(v)} of liquidity`; sub = `You asked for at least ${usd(lim)}`; break;
      case "maxAuthorityPct": title = `${pct(v)} of your wallet is in tokens the creator can still mint or freeze`; sub = `Your limit is ${pct(lim, 0)}. An observed fact, not a rating`; break;
    }
    if (!title) { title = `${RULE_LABEL[c.rule].name} is outside your limit`; sub = limitText(c.rule, lim); }
    const variant = c.rule === "maxExitCostPct" && h?.exits.every((e) => e.status === "no_route") ? "no_route" : "";
    const detail = variant === "no_route" ? `${usd(h?.paperUsd ?? 0)} on paper`
      : c.rule === "minTokenAgeDays" ? `${Math.round(v)} days old`
      : c.rule === "minLiquidityUsd" ? usd(v)
      : c.rule === "maxTop10Pct" ? pct(v, 0)
      : pct(v);
    out.push({ key: `${c.rule}:${c.token ?? ""}`, title, sub, ring, token: c.token, tone: ring === "allocation" ? "bad" : "warn", to, rule: c.rule, variant, limit: c.limit ?? null, name: s, detail, then: variant === "no_route" ? null : weekAgoText(c) });
  }
  const order: Record<Ring, number> = { allocation: 0, exitReady: 1, exposure: 2, habits: 3 };
  return out.sort((a, b) => order[a.ring] - order[b.ring]);
}

/** The token to point "See options" at: the largest holding that is over the single-token limit, else the largest non-stable. */
export const priced = (r: Review): Holding[] => r.now.holdings.filter((h) => h.paperUsd != null && h.priceUsd != null);

export function focusToken(r: Review): Holding | undefined {
  const over = r.today.filter((c) => c.status === "breach" && c.rule === "maxSingleTokenPct" && c.token).map((c) => holdingOf(r, c.token)!).filter((h) => h && h.paperUsd != null);
  if (over.length) return over.sort((a, b) => b.paperUsd - a.paperUsd)[0];
  return priced(r).filter((h) => h.kind === "other").sort((a, b) => b.paperUsd - a.paperUsd)[0];
}

/**
 * The stablecoin floor as the rules engine judged it: every stablecoin counted together, not the one being looked at.
 * null when the rule is off.
 */
export function stableFloor(r: Review): { share: number; floor: number; kept: boolean; together: boolean } | null {
  const c = r.today.find((x) => x.rule === "minUsdcPct");
  if (!c || c.value == null || c.limit == null) return null;
  const held = priced(r).filter((h) => h.kind === "stable" && h.paperUsd > 0).length;
  return { share: c.value, floor: c.limit, kept: c.status !== "breach", together: held > 1 };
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
  const ringName = e.rule ? { allocation: "Allocation", exposure: "Exposure", exitReady: "Exit-ready", habits: "Habits" }[RULE_RING[e.rule]] : "";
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

/** One row on Home: a single issue, or several tokens that broke the same rule folded into one line. */
export interface LookGroup {
  key: string;
  ring: Ring;
  tone: "bad" | "warn";
  title: string;
  sub: string;
  to: string;
  items: Look[];
}

/**
 * Fold the issues that repeat across tokens ("No route to sell A", "No route to sell B"...) into one line each.
 * Only rules that are about a token fold; a wallet-wide rule is always its own row. One token stays a plain row.
 */
export function groupLooks(looks: Look[]): LookGroup[] {
  const buckets = new Map<string, Look[]>();
  for (const l of looks) {
    const k = l.token ? `${l.rule}:${l.variant}` : l.key;
    buckets.set(k, [...(buckets.get(k) ?? []), l]);
  }
  const out: LookGroup[] = [];
  for (const [key, items] of buckets) {
    const first = items[0];
    const n = items.length;
    const names = nameList(items.map((i) => i.name));
    const lim = first.limit ?? 0;
    let title = "", sub = "";
    if (n > 1) {
      switch (first.rule) {
        case "maxSingleTokenPct": title = `${n} tokens are over your ${pct(lim, 0)} limit`; sub = names; break;
        case "maxTop10Pct": title = `${n} tokens have top-10 holders above ${pct(lim, 0)}`; sub = `${names}. An observed fact, not a rating`; break;
        case "minTokenAgeDays": title = `${n} tokens are younger than ${lim} days`; sub = names; break;
        case "maxExitCostPct":
          if (first.variant === "no_route") { title = `${n} tokens have no sell route`; sub = `${names}. Paper value is not exit value`; }
          else { title = `${n} tokens cost more than ${pct(lim, 0)} to sell`; sub = names; }
          break;
        case "minLiquidityUsd": title = `${n} tokens have under ${usd(lim)} of liquidity`; sub = names; break;
      }
    }
    if (!title) { out.push(...items.map((i) => ({ key: i.key, ring: i.ring, tone: i.tone, title: i.title, sub: i.sub, to: i.to, items: [i] }))); continue; }
    out.push({ key, ring: first.ring, tone: items.some((i) => i.tone === "bad") ? "bad" : "warn", title, sub, to: first.to, items });
  }
  const order: Record<Ring, number> = { allocation: 0, exitReady: 1, exposure: 2, habits: 3 };
  return out.sort((a, b) => order[a.ring] - order[b.ring]);
}

/** Tokens whose last trade is more than a week old: their value is a last known price. One line, not one note each. */
export function staleSummary(r: Review): { n: number; totalUsd: number; rows: { token: string; name: string; days: number; usd: number }[] } {
  const rows = r.observations
    .filter((o) => o.kind === "stale_price" && o.token)
    .map((o) => ({ token: o.token as string, name: o.symbol ?? "An unknown token", days: Number(o.values?.staleDays ?? 0), usd: Number(o.values?.paperUsd ?? 0) }))
    .sort((a, b) => b.usd - a.usd);
  return { n: rows.length, totalUsd: rows.reduce((s, x) => s + x.usd, 0), rows };
}

/** Does the new limit allow more than the old one? Switching a rule off counts as looser. Mirrors the server. */
export function isLooser(k: RuleKey, next: number | null, now: number | null): boolean {
  if (now == null) return false;
  if (next == null) return true;
  return isMinRule(k) ? next < now : next > now;
}
