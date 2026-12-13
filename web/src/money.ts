import { dateLabel, usd } from "./format";
import type { Week } from "./types";

/** The words and the arithmetic for the week's money. Fixed templates only: no model writes these. */

const FLAT = 0.005;
/** under this a week is price ticks, not news */
export const SMALL_MOVE = 0.5;

export function headline(performanceUsd: number): string {
  if (Math.abs(performanceUsd) < FLAT) return "Your holdings did not move this week.";
  if (Math.abs(performanceUsd) < SMALL_MOVE) return "Your holdings barely moved this week.";
  return `Your holdings ${performanceUsd > 0 ? "gained" : "lost"} ${usd(Math.abs(performanceUsd), { cents: true })} this week.`;
}

/** Start and end, and the money that came or went, so the headline is never mistaken for the change in the total. */
export function flowsLine(w: Week, latest: boolean): string {
  const r = w.result;
  const money = (n: number) => usd(n, { cents: true });
  const ends = `Worth ${money(r.startValueUsd)} on ${dateLabel(w.startTs)}, ${money(r.endValueUsd)} ${latest ? "now" : `by ${dateLabel(w.endTs - 1)}`}.`;
  const added = r.inflowsUsd >= FLAT ? `added ${money(r.inflowsUsd)}` : "";
  const taken = r.outflowsUsd >= FLAT ? `took out ${money(r.outflowsUsd)}` : "";
  const flows = [added, taken].filter(Boolean).join(" and ");
  return flows ? `${ends} You ${flows}, which is not counted as gain or loss.` : ends;
}

export const HOW: Record<Week["movers"]["rows"][number]["how"], string> = {
  bought: "Bought this week",
  sold: "Sold",
  traded: "Bought and sold",
  price: "Price moved",
};

/** The biggest few, and everything else folded into one figure so the list still adds up. */
export function topMovers(rows: Week["movers"]["rows"], count: number) {
  const shown = rows.length > count + 1 ? rows.slice(0, count) : rows;
  const rest = rows.slice(shown.length);
  return { shown, restCount: rest.length, restUsd: rest.reduce((s, x) => s + x.usd, 0) };
}
