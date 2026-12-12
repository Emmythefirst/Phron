import { dateLabel } from "../format";
import { dayLabelTs, dayState } from "../metrics";
import type { Review } from "../types";

const DOW = ["M", "T", "W", "T", "F", "S", "S"];
const STATE_WORD = { ok: "kept", breach: "broken", unknown: "no data" } as const;

/**
 * Every day in the history as a calendar: weeks are rows, Monday first, the newest week at the bottom.
 * Black is a clean day, pink a day with a broken rule, grey a day Phron could not check.
 */
export function Heatmap({ r, sel, onPick }: { r: Review; sel: number | null; onPick: (i: number) => void }) {
  const n = r.dayTs.length;
  const dow = (i: number) => (new Date(dayLabelTs(r, i) * 1000).getUTCDay() + 6) % 7; // Monday = 0
  const lead = dow(0);
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: n }, (_, i) => i)];
  while (cells.length % 7) cells.push(null);
  return (
    <div className="heat" role="group" aria-label="Every day, one cell each">
      <div className="heat-dow" aria-hidden="true">{DOW.map((d, i) => <span key={i}>{d}</span>)}</div>
      <div className="heat-grid">
        {cells.map((i, k) => {
          if (i == null) return <span key={k} className="hc hc-empty" />;
          const s = dayState(r, i);
          const ts = dayLabelTs(r, i);
          return (
            <button
              key={k}
              style={{ ["--c" as string]: k }}
              className={`hc hc-${s}${i === sel ? " sel" : ""}`}
              aria-pressed={i === sel}
              aria-label={`${dateLabel(ts)}: ${STATE_WORD[s]}`}
              onClick={() => onPick(i)}
            >{new Date(ts * 1000).getUTCDate()}</button>
          );
        })}
      </div>
    </div>
  );
}
