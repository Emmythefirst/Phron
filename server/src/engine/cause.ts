import { Rules, RuleCheck, TokenFacts, evaluateDay } from "./rules.ts";
import { Holding, Snapshot, normMint } from "./types.ts";

/**
 * Why a rule went from kept to broken between two points in time: did the market move, or did the person?
 * The day is replayed three ways with the same end prices: doing nothing, only the swaps, only the transfers.
 * Nothing here is estimated by a model; it is the rule engine run on three versions of the same wallet.
 *
 *  price:    doing nothing would have broken it too
 *  trade:    the swaps alone break it
 *  transfer: deposits and withdrawals alone break it
 *  mixed:    it took both, or either one would have done it
 *  rule:     the wallet as it was already broke today's limit: the person tightened the rule
 */
export type Cause = "price" | "trade" | "transfer" | "mixed" | "rule";

export interface Move {
  token: string;
  /** signed change in the token balance */
  delta: number;
  /** true when the movement is one leg of a swap */
  swap: boolean;
  tx: string;
}

export interface Break {
  rule: keyof Rules;
  token?: string;
  /** index into the day list where this run of breaks started, and the last day of the run */
  start: number;
  end: number;
  /** still broken on the last day */
  open: boolean;
}

const key = (c: { rule: string; token?: string }) => `${c.rule}:${c.token ?? ""}`;

/**
 * Every run of broken days, per rule and token. A run that starts on day 0 was already broken when the history begins.
 * A run that follows an "unknown" day is left out: Phron cannot say when it started.
 */
export function breakRuns(days: RuleCheck[][]): Break[] {
  const byDay = days.map((d) => new Map(d.map((c) => [key(c), c])));
  const out: Break[] = [];
  const last = days.length - 1;
  byDay.forEach((day, i) => {
    for (const [k, c] of day) {
      if (c.status !== "breach") continue;
      const prev = i > 0 ? byDay[i - 1].get(k) : undefined;
      if (prev?.status === "breach" || prev?.status === "unknown") continue;
      let end = i;
      while (end < last && byDay[end + 1].get(k)?.status === "breach") end++;
      out.push({ rule: c.rule, token: c.token, start: i, end, open: end === last });
    }
  });
  return out;
}

export interface Replay {
  before: Snapshot;
  after: Snapshot;
  moves: Move[];
  rules: Rules;
  facts: Record<string, TokenFacts>;
  /** price of a token at the later point, for tokens the later snapshot no longer holds */
  priceAt: (token: string) => number | null;
}

/** null when the replay cannot reproduce the break (for example a saved check that used data no longer available). */
export function causeOfBreak(r: Replay, rule: keyof Rules, token?: string): { cause: Cause; alsoTraded: boolean } | null {
  const later = new Map(r.after.holdings.map((h) => [normMint(h.token), h.priceUsd]));
  const price = (t: string) => later.get(t) ?? r.priceAt(t);
  const breaks = (s: Snapshot) => evaluateDay(s, r.rules, r.facts).some((c) => c.rule === rule && (c.token ?? undefined) === token && c.status === "breach");

  if (!breaks(r.after)) return null;

  const replay = (moves: Move[]): Snapshot => {
    const bals = new Map<string, number>();
    for (const h of r.before.holdings) bals.set(normMint(h.token), (bals.get(normMint(h.token)) ?? 0) + h.balance);
    for (const m of moves) bals.set(normMint(m.token), (bals.get(normMint(m.token)) ?? 0) + m.delta);
    const holdings: Holding[] = [...bals].filter(([, b]) => b > 1e-9).map(([t, b]) => ({ token: t, balance: b, priceUsd: price(t) }));
    return { ts: r.after.ts, holdings };
  };

  const traded = r.moves.some((m) => m.swap && (token == null || normMint(m.token) === token));
  if (breaks(r.before)) return { cause: "rule", alsoTraded: traded };
  if (breaks(replay([]))) return { cause: "price", alsoTraded: traded };
  const byTrade = breaks(replay(r.moves.filter((m) => m.swap)));
  const byTransfer = breaks(replay(r.moves.filter((m) => !m.swap)));
  return { cause: byTrade && !byTransfer ? "trade" : byTransfer && !byTrade ? "transfer" : "mixed", alsoTraded: traded };
}
