import { useMemo, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { dateLabel, weekday } from "../format";
import { dayLabelTs } from "../metrics";
import type { DayStatus, Review } from "../types";

/** One colour per day: broken if any rule broke, kept if any was checked and none broke, otherwise no data. */
function dayState(r: Review, i: number): DayStatus {
  const s = r.ruleHistories.map((h) => h.days[i]);
  if (s.includes("breach")) return "breach";
  if (s.includes("ok")) return "ok";
  return "unknown";
}

/**
 * The review's whole history as a strip of days. The outlined window is the seven days the rings are showing:
 * tap or drag to move its last day, or use the arrow keys. No animation while scrubbing, it is used constantly.
 */
export function Scrubber({ r, end, onChange, playing, onPlay }: { r: Review; end: number; onChange: (i: number) => void; playing: boolean; onPlay: () => void }) {
  const n = r.dayTs.length;
  const min = Math.min(6, n - 1);
  const ref = useRef<HTMLDivElement>(null);
  const states = useMemo(() => r.dayTs.map((_, i) => dayState(r, i)), [r]);
  const start = Math.max(0, end - 6);
  const clamp = (i: number) => Math.max(min, Math.min(n - 1, i));
  const at = (clientX: number) => {
    const b = ref.current!.getBoundingClientRect();
    return clamp(Math.floor(((clientX - b.left) / b.width) * n));
  };
  const down = (e: PointerEvent) => { e.currentTarget.setPointerCapture(e.pointerId); onChange(at(e.clientX)); };
  const move = (e: PointerEvent) => { if (e.buttons) onChange(at(e.clientX)); };
  const key = (e: KeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -7, PageUp: 7 };
    if (e.key in step) onChange(clamp(end + step[e.key]));
    else if (e.key === "Home") onChange(min);
    else if (e.key === "End") onChange(n - 1);
    else return;
    e.preventDefault();
  };
  const weeks = Math.max(1, Math.round(n / 7));
  return (
    <div className="scrub">
      <div className="scrub-head">
        <span className="lbl">Look back over the last {weeks} weeks</span>
        <button className="btn btn-ghost btn-sm auto" onClick={onPlay}>{playing ? "Pause" : "Play it back"}</button>
      </div>
      <div
        ref={ref} className="scrub-track" role="slider" tabIndex={0} aria-label="Day to look at"
        aria-valuemin={min} aria-valuemax={n - 1} aria-valuenow={end}
        aria-valuetext={`The 7 days to ${weekday(dayLabelTs(r, end))}, ${dateLabel(dayLabelTs(r, end))}`}
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        onPointerDown={down} onPointerMove={move} onKeyDown={key}
      >
        {states.map((s, i) => <span key={i} className={`sd sd-${s}`} />)}
        <span className="scrub-win" style={{ left: `calc((100% + 2px) * ${start} / ${n})`, width: `calc((100% + 2px) * ${end - start + 1} / ${n} - 2px)` }} />
      </div>
      <div className="scrub-axis"><span>{dateLabel(dayLabelTs(r, 0))}</span><span>Today</span></div>
    </div>
  );
}
