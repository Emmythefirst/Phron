import { exitFor } from "./copy";
import { RULE_RING } from "./format";
import type { DayStatus, Review, Ring } from "./types";

const CORE: Ring[] = ["allocation", "exposure", "exitReady"];

/** The rings to draw and count: the three every wallet has, plus Habits only while a habit rule is on. */
export function activeRings(r: Review): Ring[] {
  return r.ruleHistories.some((h) => RULE_RING[h.rule] === "habits") ? [...CORE, "habits"] : CORE;
}

/**
 * The calendar day an entry describes. Each saved check is the state at a UTC midnight, which closes the day
 * before it, so those are labelled one day earlier. Only the last entry is "now" and keeps its own day.
 */
export function dayLabelTs(r: Review, i: number): number {
  return i >= r.dayTs.length - 1 ? r.dayTs[i] : r.dayTs[i] - 86400;
}

/** One status per day: broken if any rule broke, kept if any was checked and none broke, otherwise no data. */
export function dayState(r: Review, i: number): DayStatus {
  const s = r.ruleHistories.map((h) => h.days[i]);
  if (s.includes("breach")) return "breach";
  if (s.includes("ok")) return "ok";
  return "unknown";
}

/** Kept and checked rule-days in the seven days ending at day index `end` (three rings, one segment a day). */
export function windowTally(r: Review, end: number): { kept: number; known: number } {
  const hi = Math.max(0, Math.min(end, r.dayTs.length - 1));
  const lo = Math.max(0, hi - 6);
  let kept = 0, known = 0;
  for (const ring of activeRings(r)) {
    for (let i = lo; i <= hi; i++) {
      const s = r.ruleHistories.filter((h) => RULE_RING[h.rule] === ring).map((h) => h.days[i]);
      if (s.length === 0) continue;
      const st: DayStatus = s.includes("breach") ? "breach" : s.includes("ok") ? "ok" : "unknown";
      if (st !== "unknown") { known++; if (st === "ok") kept++; }
    }
  }
  return { kept, known };
}

/**
 * The day index a weekly review is counted to. The newest week runs to today so it agrees with Home; an older week ends at the
 * midnight that closes it.
 */
export function weekEndIndex(r: Review, weekIdx: number): number {
  if (weekIdx >= r.weeks.length - 1) return r.dayTs.length - 1;
  return Math.max(0, r.dayTs.findIndex((t) => t >= r.weeks[weekIdx].endTs));
}

/** This window against the one before it. `prev` is null when there is not a full earlier window to compare with. */
export function weekCompare(r: Review, end: number) {
  const cur = windowTally(r, end);
  const prev = end - 7 >= 6 ? windowTally(r, end - 7) : null;
  return { ...cur, prev: prev && prev.known > 0 ? prev : null };
}

/**
 * Clean days in a row ending at `end`, and the best run in the whole history.
 * A clean day is one where at least one rule was checked and none broke; a day with no data ends a run
 * because Phron cannot say it was clean.
 */
export function streaks(r: Review, end: number): { current: number; best: number } {
  let best = 0, run = 0;
  for (let i = 0; i < r.dayTs.length; i++) {
    if (dayState(r, i) === "ok") { run++; best = Math.max(best, run); } else run = 0;
  }
  let current = 0;
  for (let i = Math.min(end, r.dayTs.length - 1); i >= 0 && dayState(r, i) === "ok"; i--) current++;
  return { current, best };
}

/**
 * What the wallet is worth on paper against what selling it would return.
 * Stablecoins and SOL count at their value; quoted tokens at their Jupiter quote; a token with no route counts as zero;
 * small positions Phron did not quote count at paper value and are reported as unchecked.
 */
export function exitSummary(r: Review) {
  let paper = 0, exit = 0, noRoute = 0, noRouteUsd = 0, unchecked = 0;
  for (const h of r.now.holdings) {
    if (h.priceUsd == null || h.paperUsd == null) continue;
    paper += h.paperUsd;
    if (h.kind === "stable" || h.kind === "sol") { exit += h.paperUsd; continue; }
    const e = exitFor(h, 1) ?? h.exits[h.exits.length - 1];
    if (!e) { exit += h.paperUsd; unchecked++; }
    else if (e.status === "ok") exit += e.outUsdc;
    else if (e.status === "no_route") { noRoute++; noRouteUsd += h.paperUsd; }
    else { exit += h.paperUsd; unchecked++; }
  }
  return { paper, exit, noRoute, noRouteUsd, unchecked };
}

/* ---------- Insights: everything here is arithmetic on the rule history, nothing is guessed ---------- */

/** Kept share of checked rule-days for each of the last `count` weeks, oldest first. */
export function weeklyTrend(r: Review, count = 8): { end: number; kept: number; known: number; pct: number | null }[] {
  const out: { end: number; kept: number; known: number; pct: number | null }[] = [];
  for (let k = count - 1; k >= 0; k--) {
    const end = r.dayTs.length - 1 - k * 7;
    if (end < 6) continue;
    const t = windowTally(r, end);
    out.push({ end, ...t, pct: t.known > 0 ? (t.kept / t.known) * 100 : null });
  }
  return out;
}

/** A plain-words read of this week against the one before. Says "first week" when there is nothing to compare. */
export function reflection(r: Review): { title: string; body: string } {
  const cur = windowTally(r, r.dayTs.length - 1);
  const prev = r.dayTs.length - 8 >= 6 ? windowTally(r, r.dayTs.length - 8) : null;
  if (cur.known === 0) return { title: "Nothing to reflect on yet.", body: "No rule was checked in the last seven days." };
  const body = (p: string) => `You kept ${cur.kept} of ${cur.known} rule-days.${p}`;
  if (!prev || prev.known === 0) return { title: "Your first full week.", body: body(" There is no earlier week to compare it with yet.") };
  const a = cur.kept / cur.known, b = prev.kept / prev.known;
  const tail = ` The week before, it was ${prev.kept} of ${prev.known}.`;
  if (a - b > 0.05) return { title: "A better week than the last.", body: body(tail) };
  if (b - a > 0.05) return { title: "A small dip from last week.", body: body(tail) + " Dips happen, and this one is only counted, not judged." };
  return { title: "About the same as last week.", body: body(tail) };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Clean-day rate for each weekday, Monday first. A weekday needs at least two checked days before it counts. */
export function weekdayPattern(r: Review) {
  const ok = Array(7).fill(0), checked = Array(7).fill(0);
  for (let i = 0; i < r.dayTs.length; i++) {
    const s = dayState(r, i);
    if (s === "unknown") continue;
    const wd = new Date(dayLabelTs(r, i) * 1000).getUTCDay();
    checked[wd]++; if (s === "ok") ok[wd]++;
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  const rates = order.map((d) => (checked[d] >= 2 ? ok[d] / checked[d] : null));
  const known = rates.filter((x): x is number => x != null);
  const anyClean = known.some((x) => x > 0);
  let best: number | null = null, worst: number | null = null;
  if (known.length >= 2 && anyClean) {
    const max = Math.max(...known), min = Math.min(...known);
    if (max > min) { best = rates.indexOf(max); worst = rates.indexOf(min); }
  }
  return { rates, best, worst, bestName: best == null ? null : WEEKDAYS[order[best]], worstName: worst == null ? null : WEEKDAYS[order[worst]], anyClean, checkedDays: checked.reduce((a, b) => a + b, 0) };
}

/** Kept share of checked days for each rule over the whole history. Needs 7 checked days to count as a rate. */
export function ruleRates(r: Review) {
  return r.ruleHistories
    .filter((h) => r.rules[h.rule] != null)
    .map((h) => {
      const checked = h.days.filter((d) => d !== "unknown").length;
      const kept = h.days.filter((d) => d === "ok").length;
      return { rule: h.rule, kept, checked, pct: checked >= 7 ? (kept / checked) * 100 : null };
    });
}

/** The rules' best ("anchor") and weakest, only when there are at least two rated rules and they differ. */
export function anchorAndWeakest(r: Review) {
  const rated = ruleRates(r).filter((x) => x.pct != null);
  if (rated.length < 2) return { anchor: null, weakest: null };
  const sorted = [...rated].sort((a, b) => (b.pct as number) - (a.pct as number));
  const anchor = sorted[0], weakest = sorted[sorted.length - 1];
  return anchor.pct === weakest.pct ? { anchor: null, weakest: null } : { anchor, weakest };
}

/** Per-rule clean-day runs: the current run ending at `end`, and the best in the history. */
export function ruleStreaks(r: Review, rule: string, end = r.dayTs.length - 1) {
  const days = r.ruleHistories.find((h) => h.rule === rule)?.days ?? [];
  let best = 0, run = 0;
  for (const d of days) { if (d === "ok") { run++; best = Math.max(best, run); } else run = 0; }
  let current = 0;
  for (let i = Math.min(end, days.length - 1); i >= 0 && days[i] === "ok"; i--) current++;
  return { current, best, kept: days.filter((d) => d === "ok").length, broken: days.filter((d) => d === "breach").length, checked: days.filter((d) => d !== "unknown").length };
}

/**
 * What the wallet moved since yesterday's close, from the tokens that have a price move to go on.
 * Stablecoins count as flat. Returns null when less than 60% of the wallet's value can be measured, because a figure
 * built from a sliver of the wallet would read as more than it is.
 */
export function todayMove(r: Review): { usd: number; pct: number } | null {
  let total = 0, covered = 0, delta = 0;
  for (const h of r.now.holdings) {
    if (h.paperUsd == null || h.priceUsd == null) continue;
    total += h.paperUsd;
    if (h.kind === "stable") { covered += h.paperUsd; continue; }
    if (h.changePct == null) continue;
    covered += h.paperUsd;
    delta += h.paperUsd - h.paperUsd / (1 + h.changePct / 100);
  }
  if (total <= 0 || covered / total < 0.6) return null;
  const before = total - delta;
  return { usd: delta, pct: before > 0 ? (delta / before) * 100 : 0 };
}

/** Balances under a dollar: dust that crowds the list. Anything over a limit stays visible whatever its size. */
export const SMALL_USD = 1;
export function isSmall(h: { paperUsd: number; kind: string; sharePct: number }, limit: number | null): boolean {
  if (h.kind !== "other") return false;
  if (limit != null && h.sharePct > limit) return false;
  return h.paperUsd < SMALL_USD;
}
