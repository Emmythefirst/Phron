import { weekCompare } from "./metrics";
import { headline } from "./money";
import type { Review } from "./types";

/* What this device has already been shown. Kept in localStorage; nothing here goes to the server. */
const TOUR_KEY = "phron.tourDone";
const CYCLE_PREFIX = "phron.weekPrompt.";

function get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } }
function set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }

export const tourDone = () => get(TOUR_KEY) === "1";
export const markTourDone = () => set(TOUR_KEY, "1");
export const cycleSeen = (address: string) => get(CYCLE_PREFIX + address);
export const markCycleSeen = (address: string, id: string) => set(CYCLE_PREFIX + address, id);
export function resetOnboarding() {
  try {
    localStorage.removeItem(TOUR_KEY);
    Object.keys(localStorage).filter((k) => k.startsWith(CYCLE_PREFIX)).forEach((k) => localStorage.removeItem(k));
  } catch { /* private mode */ }
}

/** The four tabs the tour walks through, in order. The last one is where a new person starts using the app. */
export const TOUR: { to: string; title: string; line: string; body: string }[] = [
  { to: "/home", title: "Overview", line: "Your week at a glance.", body: "First, what your holdings did this week and which tokens moved it. Below that, how often you stayed inside your own limits." },
  { to: "/portfolio", title: "Portfolio", line: "What you hold, and what it would sell for.", body: "Paper value is not exit value. Each token shows a real sell quote, or says plainly that no route was found." },
  { to: "/insights", title: "Insights", line: "What Phron noticed.", body: "Patterns in your own history: which rule slips most, which days, and how this week compares with the last." },
  { to: "/rules", title: "Rules", line: "This is where you decide.", body: "Set limits for size, cash and exit cost, then save them. You can also commit them to Solana, as proof of what you agreed to. Phron never says what to buy or sell." },
];

const DAY = 86400;

/**
 * The weekly prompt is due from Saturday to Monday (UTC) and shown once per weekend. The cycle id is the Saturday
 * that opened it, so Saturday, Sunday and Monday of one weekend share an id and a second visit stays quiet.
 */
export function reviewCycle(nowMs: number): { id: string; due: boolean } {
  const day = Math.floor(nowMs / 1000 / DAY);          // days since 1970-01-01 (a Thursday)
  const dow = (day + 4) % 7;                            // 0 = Sunday … 6 = Saturday
  const sinceSat = (dow + 1) % 7;                       // 0 on Saturday, 1 Sunday, 2 Monday … 6 Friday
  const sat = day - sinceSat;
  return { id: new Date(sat * DAY * 1000).toISOString().slice(0, 10), due: sinceSat <= 2 };
}

/** The latest week in a sentence or two: the money, then the rules. null when there is no week to speak of. */
export function weekLine(r: Review): string | null {
  const week = r.weeks[r.weeks.length - 1];
  if (!week) return null;
  const money = headline(week.result.performanceUsd);
  const c = weekCompare(r, r.dayTs.length - 1);
  if (c.known === 0) return money;
  const base = `${money} You kept ${c.kept} of ${c.known} rule-days`;
  if (!c.prev) return `${base}.`;
  if (c.kept === c.prev.kept) return `${base}, the same as the week before.`;
  return `${base}, ${c.kept > c.prev.kept ? "up" : "down"} from ${c.prev.kept} the week before.`;
}
