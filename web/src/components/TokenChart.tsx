import { useState } from "react";
import { dateLabel, price } from "../format";
import type { Holding } from "../types";
import { Plot } from "./Plot";

type Range = "2w" | "1m" | "all";
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "2w", label: "2W", days: 14 },
  { id: "1m", label: "1M", days: 30 },
  { id: "all", label: "2M", days: Infinity },
];

/** A token's daily price for up to two months. Only drawn when the token is trading now; a stale price is never charted. */
export function TokenChart({ h }: { h: Holding }) {
  const [range, setRange] = useState<Range>("all");
  const [hover, setHover] = useState<number | null>(null);
  const all = h.prices ?? [];
  if (all.length < 5) return null;
  const n = RANGES.find((x) => x.id === range)!.days;
  const pts = all.slice(Math.max(0, all.length - Math.min(all.length, n)));
  const vals = pts.map((p) => p.price);
  const last = vals.length - 1;
  const shown = hover ?? last;
  const change = ((vals[shown] - vals[0]) / vals[0]) * 100;
  const day = (k: number) => (k === last ? "Today" : dateLabel(pts[k].ts));
  const dir = Math.abs(change) < 0.05 ? "Flat" : change > 0 ? "Up" : "Down";

  return (
    <div className="vchart" style={{ marginTop: 20 }}>
      <div className="vc-head">
        <div>
          <div className="lbl sub" style={{ fontWeight: 400 }}>{hover == null ? "Price" : `Price, ${day(shown)}`}</div>
          <div className="vc-num num" style={{ fontSize: 32, lineHeight: "36px" }}>{price(vals[shown])}</div>
          <div className="vc-delta">
            {shown === 0 ? "The start of this range" : <><b className={change >= 0 ? "up" : "down"}>{dir} {Math.abs(change).toFixed(Math.abs(change) < 10 ? 1 : 0)}%</b> since {day(0)}</>}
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
        valueText={(k) => `${day(k)}: ${price(vals[k])}`}
        startLabel={day(0)} endLabel="Today"
      />
    </div>
  );
}
