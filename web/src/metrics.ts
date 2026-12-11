import { exitFor } from "./copy";
import { RULE_RING } from "./format";
import type { DayStatus, Review, Ring } from "./types";

const RINGS: Ring[] = ["allocation", "exposure", "exitReady"];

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
  for (const ring of RINGS) {
    for (let i = lo; i <= hi; i++) {
      const s = r.ruleHistories.filter((h) => RULE_RING[h.rule] === ring).map((h) => h.days[i]);
      if (s.length === 0) continue;
      const st: DayStatus = s.includes("breach") ? "breach" : s.includes("ok") ? "ok" : "unknown";
      if (st !== "unknown") { known++; if (st === "ok") kept++; }
    }
  }
  return { kept, known };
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
