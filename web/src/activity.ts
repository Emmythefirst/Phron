import { RULE_LABEL, holdingOf, nameList } from "./copy";
import { MINUS, usd } from "./format";
import type { Review, RuleKey } from "./types";

export type ActivityKind = "break" | "fixed" | "trade" | "money";

export interface ActivityRow {
  key: string;
  ts: number;
  kind: ActivityKind;
  title: string;
  /** the single rule a row is about, so it can link there */
  rule?: RuleKey;
  amount?: string;
  tx?: string;
}

const day = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);

/**
 * The timeline as table rows, newest first. Rules that broke (or came back) on the same day share one row, because
 * "two rules broke on Saturday" is one thing that happened, not two sentences.
 */
export function activityRows(r: Review): ActivityRow[] {
  const rows: ActivityRow[] = [];
  const rules = new Map<string, { kind: "break" | "fixed"; ts: number; rules: RuleKey[] }>();
  for (const [i, e] of r.events.entries()) {
    const name = () => e.symbol ?? holdingOf(r, e.token)?.symbol ?? "a token";
    if ((e.type === "rule_broken" || e.type === "rule_back_within") && e.rule) {
      const kind = e.type === "rule_broken" ? "break" : "fixed";
      const key = `${day(e.ts)}:${kind}`;
      const g = rules.get(key) ?? { kind, ts: e.ts, rules: [] };
      if (!g.rules.includes(e.rule)) g.rules.push(e.rule);
      g.ts = Math.max(g.ts, e.ts);
      rules.set(key, g);
    } else if (e.type === "swap") {
      rows.push({ key: `s${i}`, ts: e.ts, kind: "trade", title: `Swapped ${name()} for ${e.symbolOut ?? "another token"}`, amount: e.values.inUsd != null ? usd(e.values.inUsd) : undefined, tx: e.evidenceTx[0] });
    } else if (e.type === "deposit" || e.type === "withdrawal") {
      const sign = e.type === "deposit" ? "+" : MINUS;
      rows.push({ key: `m${i}`, ts: e.ts, kind: "money", title: e.type === "deposit" ? `${name()} came in` : `${name()} went out`, amount: e.values.usd != null ? `${sign}${usd(e.values.usd)}` : undefined, tx: e.evidenceTx[0] });
    }
  }
  for (const [key, g] of rules) {
    const names = nameList(g.rules.map((k) => RULE_LABEL[k].name));
    rows.push({ key, ts: g.ts, kind: g.kind, title: g.kind === "break" ? `${names} broke` : `${names} back within ${g.rules.length === 1 ? "its limit" : "their limits"}`, rule: g.rules.length === 1 ? g.rules[0] : undefined });
  }
  return rows.sort((a, b) => b.ts - a.ts);
}
