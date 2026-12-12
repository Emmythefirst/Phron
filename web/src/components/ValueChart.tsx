import { useState } from "react";
import { MINUS, dateLabel, usd } from "../format";
import { dayLabelTs } from "../metrics";
import type { Review } from "../types";
import { Plot } from "./Plot";

type Range = "1w" | "1m" | "all";
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "1w", label: "1W", days: 8 },
  { id: "1m", label: "1M", days: 31 },
  { id: "all", label: "All", days: Infinity },
];

/**
 * Paper value over time. The exit value is only known for today (past exit quotes do not exist), so it is one marker,
 * not a second line. Move over the chart, or use the arrow keys, to read any day.
 */
export function ValueChart({ r, exit, today }: { r: Review; exit: number; today?: { usd: number; pct: number } | null }) {
  const [range, setRange] = useState<Range>("all");
  const [hover, setHover] = useState<number | null>(null);
  const all = r.dayValues ?? [];
  if (all.length < 2) return null;
  const n = RANGES.find((x) => x.id === range)!.days;
  const lo = Math.max(0, all.length - Math.min(all.length, n));
  const idx = Array.from({ length: all.length - lo }, (_, k) => lo + k);
  const vals = idx.map((i) => all[i]);
  const last = vals.length - 1;
  const shown = hover ?? last;
  const change = vals[shown] - vals[0];
  const showExit = exit > 0 && Math.abs(vals[last] - exit) / Math.max(1, vals[last]) > 0.01;
  const dayName = (k: number) => (idx[k] === all.length - 1 ? "Today" : dateLabel(dayLabelTs(r, idx[k])));
  // a difference in what it is worth, not a gain: money added or taken out is inside it, so no "up" and no green
  const versus = Math.abs(change) < 0.005 ? "Same as" : `${usd(Math.abs(change))} ${change > 0 ? "more" : "less"} than`;

  return (
    <div className="vchart">
      <div className="vc-head">
        <div>
          <div className="lbl sub" style={{ fontWeight: 400 }}>{hover == null ? "Worth on paper" : `Worth on paper, ${dayName(shown)}`}</div>
          <div className="vc-num num">{usd(vals[shown])}</div>
          <div className="vc-delta">
            {hover == null || shown !== 0
              ? <>{versus} on {dayName(0)}, deposits included</>
              : "The start of this range"}
            {hover == null && today && Math.abs(today.usd) >= 0.005 && (
              <span className="vc-today" title="Since yesterday's close, 00:00 UTC"> · Today <b className={today.usd >= 0 ? "up" : "down"}>{today.usd >= 0 ? "+" : MINUS}{usd(Math.abs(today.usd))} ({today.usd >= 0 ? "+" : MINUS}{Math.abs(today.pct).toFixed(1)}%)</b></span>
            )}
          </div>
        </div>
        <div className="seg" role="group" aria-label="Range">
          {RANGES.map((x) => (
            <button key={x.id} className={x.id === range ? "on" : ""} aria-pressed={x.id === range} onClick={() => { setRange(x.id); setHover(null); }}>{x.label}</button>
          ))}
        </div>
      </div>
      <Plot
        values={vals} hover={hover} onHover={setHover} label="Day to read"
        valueText={(k) => `${dayName(k)}: ${usd(vals[k])}`}
        startLabel={dayName(0)} endLabel="Today" marker={showExit ? exit : null}
      />
      {showExit && (
        <div className="vc-legend">
          <span><i className="vc-key paper" />Paper value</span>
          <span><i className="vc-key exit" />If you sold it all today, about {usd(exit)}</span>
        </div>
      )}
    </div>
  );
}
