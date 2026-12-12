import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

const H = 220, PT = 14, PB = 28, PX = 7; // PX: room for the end dots

/**
 * The shared line plot: a line, a soft fill, a crosshair you can move with the pointer or the arrow keys,
 * and an optional hollow marker on the last point. It owns no header; the parent shows what is under the crosshair.
 */
export function Plot({ values, hover, onHover, label, valueText, startLabel, endLabel, marker }: {
  values: number[];
  hover: number | null;
  onHover: (i: number | null) => void;
  label: string;
  valueText: (i: number) => string;
  startLabel: string;
  endLabel: string;
  marker?: number | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el); setW(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  const last = values.length - 1;
  if (last < 1) return null;
  const all = marker != null ? [...values, marker] : values;
  const min = Math.min(...all), max = Math.max(...all);
  // never zoom in past 15% of the level: a small move should look small, not like a cliff
  const span = Math.max(max - min, max * 0.15, 1e-12);
  const pad = span * 0.12;
  const y = (v: number) => PT + (1 - (v - (min - pad)) / (span + pad * 2)) * (H - PT - PB);
  const x = (k: number) => PX + (k / last) * (w - 2 * PX);
  const line = values.map((v, k) => `${k === 0 ? "M" : "L"}${x(k).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last)},${H - PB} L${x(0)},${H - PB} Z`;
  const shown = hover ?? last;

  const at = (clientX: number) => {
    const b = box.current!.getBoundingClientRect();
    return Math.max(0, Math.min(last, Math.round(((clientX - b.left - PX) / (b.width - 2 * PX)) * last)));
  };
  const move = (e: PointerEvent) => onHover(at(e.clientX));
  const key = (e: KeyboardEvent) => {
    const cur = hover ?? last;
    if (e.key === "ArrowLeft") onHover(Math.max(0, cur - 1));
    else if (e.key === "ArrowRight") onHover(Math.min(last, cur + 1));
    else if (e.key === "Home") onHover(0);
    else if (e.key === "End") onHover(last);
    else if (e.key === "Escape") onHover(null);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={box} className="vc-plot" tabIndex={0} role="slider" aria-label={label}
      aria-valuemin={0} aria-valuemax={last} aria-valuenow={shown} aria-valuetext={valueText(shown)}
      onPointerMove={move} onPointerDown={move} onPointerLeave={() => onHover(null)} onKeyDown={key} onBlur={() => onHover(null)}
    >
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
        {[0, 0.5, 1].map((f) => <line key={f} className="vc-grid" x1={0} x2={w} y1={PT + f * (H - PT - PB)} y2={PT + f * (H - PT - PB)} />)}
        <path className="vc-area" d={area} />
        <path className="vc-line chart-line" d={line} pathLength={1} />
        {hover != null && <line className="vc-cross" x1={x(shown)} x2={x(shown)} y1={PT} y2={H - PB} />}
        <circle className="vc-dot" cx={x(shown)} cy={y(values[shown])} r={4.5} />
        {marker != null && <line className="vc-exitline" x1={0} x2={w} y1={y(marker)} y2={y(marker)} />}
        {marker != null && <circle className="vc-exit" cx={x(last)} cy={y(marker)} r={5.5} />}
      </svg>
      <div className="vc-axis"><span>{startLabel}</span><span>{endLabel}</span></div>
    </div>
  );
}
