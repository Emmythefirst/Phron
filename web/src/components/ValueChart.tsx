import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dateLabel, usd } from "../format";
import { dayLabelTs } from "../metrics";
import type { Review } from "../types";

type Range = "1w" | "1m" | "all";
const RANGES: { id: Range; label: string; days: number }[] = [
  { id: "1w", label: "1W", days: 8 },
  { id: "1m", label: "1M", days: 31 },
  { id: "all", label: "All", days: Infinity },
];

const H = 220, PT = 14, PB = 28;

/**
 * Paper value over time. The exit value is only known for today (past exit quotes do not exist), so it is one marker,
 * not a second line. Move over the chart, or use the arrow keys, to read any day.
 */
export function ValueChart({ r, exit }: { r: Review; exit: number }) {
  const [range, setRange] = useState<Range>("all");
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el); setW(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const all = r.dayValues ?? [];
  if (all.length < 2) return null;
  const n = RANGES.find((x) => x.id === range)!.days;
  const lo = Math.max(0, all.length - Math.min(all.length, n));
  const idx = Array.from({ length: all.length - lo }, (_, k) => lo + k);
  const vals = idx.map((i) => all[i]);
  const last = vals.length - 1;
  const min = Math.min(...vals), max = Math.max(...vals);
  // never zoom in past 15% of the level: a $14 move on a $92 balance should look small, not like a cliff
  const span = Math.max(max - min, max * 0.15, 1);
  const pad = span * 0.12;
  const y = (v: number) => PT + (1 - (v - (min - pad)) / (span + pad * 2)) * (H - PT - PB);
  const x = (k: number) => (k / Math.max(1, last)) * w;
  const line = vals.map((v, k) => `${k === 0 ? "M" : "L"}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${w},${H - PB} L0,${H - PB} Z`;

  const shown = hover ?? last;
  const first = vals[0], now = vals[shown];
  const change = now - first;
  const showExit = exit > 0 && Math.abs(vals[last] - exit) / Math.max(1, vals[last]) > 0.01;

  const at = (clientX: number) => {
    const b = box.current!.getBoundingClientRect();
    return Math.max(0, Math.min(last, Math.round(((clientX - b.left) / b.width) * last)));
  };
  const move = (e: PointerEvent) => setHover(at(e.clientX));
  const key = (e: KeyboardEvent) => {
    const cur = hover ?? last;
    if (e.key === "ArrowLeft") setHover(Math.max(0, cur - 1));
    else if (e.key === "ArrowRight") setHover(Math.min(last, cur + 1));
    else if (e.key === "Home") setHover(0);
    else if (e.key === "End") setHover(last);
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };
  const dayName = (k: number) => (idx[k] === all.length - 1 ? "Today" : dateLabel(dayLabelTs(r, idx[k])));
  const trend = Math.abs(change) < 0.005 ? "Unchanged" : change > 0 ? "Up" : "Down";

  return (
    <div className="vchart">
      <div className="vc-head">
        <div>
          <div className="lbl sub" style={{ fontWeight: 400 }}>{hover == null ? "Worth on paper" : `Worth on paper, ${dayName(shown)}`}</div>
          <div className="vc-num num">{usd(now)}</div>
          <div className="vc-delta">
            {hover == null || shown !== 0
              ? <><b className={change >= 0 ? "up" : "down"}>{trend} {change === 0 ? "" : usd(Math.abs(change))}</b> since {dayName(0)}</>
              : "The start of this range"}
          </div>
        </div>
        <div className="seg" role="group" aria-label="Range">
          {RANGES.map((x) => (
            <button key={x.id} className={x.id === range ? "on" : ""} aria-pressed={x.id === range} onClick={() => { setRange(x.id); setHover(null); }}>{x.label}</button>
          ))}
        </div>
      </div>
      <div
        ref={box} className="vc-plot" tabIndex={0} role="slider" aria-label="Day to read"
        aria-valuemin={0} aria-valuemax={last} aria-valuenow={shown} aria-valuetext={`${dayName(shown)}: ${usd(now)}`}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} onKeyDown={key} onBlur={() => setHover(null)}
      >
        <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
          <path className="vc-area" d={area} />
          <path className="vc-line chart-line" d={line} pathLength={1} />
          {hover != null && <line className="vc-cross" x1={x(shown)} x2={x(shown)} y1={PT} y2={H - PB} />}
          <circle className="vc-dot" cx={x(shown)} cy={y(vals[shown])} r={4.5} />
          {showExit && <circle className="vc-exit" cx={x(last)} cy={y(exit)} r={5} />}
        </svg>
        <div className="vc-axis"><span>{dayName(0)}</span><span>Today</span></div>
      </div>
      {showExit && (
        <div className="vc-legend">
          <span><i className="vc-key paper" />Paper value</span>
          <span><i className="vc-key exit" />If you sold it all today, about {usd(exit)}</span>
        </div>
      )}
    </div>
  );
}
