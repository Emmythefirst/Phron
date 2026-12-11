import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { RULE_LABEL } from "../copy";
import { dateLabel, weekday } from "../format";
import { dayLabelTs } from "../metrics";
import type { Review, RuleKey } from "../types";

const MIN_RULES = new Set<string>(["minUsdcPct", "minTokenAgeDays"]);

/**
 * One bar per day: the rule's actual value that day, against a dashed line at the limit.
 * Black bars were inside the limit, pink bars broke it, a thin grey stub is a day Phron could not measure.
 */
export function RuleBars({ r, rule }: { r: Review; rule: RuleKey }) {
  const values = r.ruleSeries?.[rule] ?? [];
  const days = r.ruleHistories.find((h) => h.rule === rule)?.days ?? [];
  const limit = r.rules[rule] ?? 0;
  const unit = RULE_LABEL[rule].unit;
  const isMin = MIN_RULES.has(rule);
  const n = values.length;
  const [sel, setSel] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  if (n === 0) return null;

  const real = values.filter((v): v is number => v != null);
  const cap = unit === "%" ? 100 : Infinity;
  const ymax = Math.min(cap, Math.max(limit * 2, ...real, 1) * 1.05);
  const fmt = (v: number) => (unit === "%" ? `${v < 10 ? v.toFixed(1) : Math.round(v)}%` : `${Math.round(v)} days`);
  const at = (clientX: number) => {
    const b = ref.current!.getBoundingClientRect();
    return Math.max(0, Math.min(n - 1, Math.floor(((clientX - b.left) / b.width) * n)));
  };
  const key = (e: KeyboardEvent) => {
    const cur = sel ?? n - 1;
    if (e.key === "ArrowLeft") setSel(Math.max(0, cur - 1));
    else if (e.key === "ArrowRight") setSel(Math.min(n - 1, cur + 1));
    else if (e.key === "Escape") setSel(null);
    else return;
    e.preventDefault();
  };
  const move = (e: PointerEvent) => setSel(at(e.clientX));
  const i = sel ?? n - 1;
  const v = values[i];
  const st = days[i] ?? "unknown";
  const when = i === n - 1 ? "Today" : `${weekday(dayLabelTs(r, i))}, ${dateLabel(dayLabelTs(r, i))}`;

  return (
    <div className="rbars-wrap">
      <div className="rb-head">
        <div>
          <div className="lbl sub" style={{ fontWeight: 400 }}>{when}</div>
          <div className="rb-val num">{v == null ? "No data" : fmt(v)}</div>
        </div>
        <div className="rb-side">
          <span className={st === "ok" ? "badge b-ok" : st === "breach" ? "badge b-bad" : "badge b-mute"}>{st === "ok" ? "Kept" : st === "breach" ? "Broken" : "No data"}</span>
          <span className="rs">{isMin ? "At least" : "At most"} {fmt(limit)}</span>
        </div>
      </div>
      <div
        ref={ref} className="rb-plot" tabIndex={0} role="slider" aria-label="Day to read" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={i}
        aria-valuetext={`${when}: ${v == null ? "no data" : fmt(v)}, ${st === "ok" ? "kept" : st === "breach" ? "broken" : "no data"}`}
        style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
        onPointerMove={move} onPointerDown={move} onPointerLeave={() => setSel(null)} onKeyDown={key} onBlur={() => setSel(null)}
      >
        {values.map((x, k) => (
          <div key={k} className={`rbar${k === i ? " on" : ""}`}>
            <div className={`rbar-fill rbar-${x == null ? "unknown" : days[k] === "breach" ? "breach" : "ok"}`} style={{ height: x == null ? "3px" : `${Math.max(2, Math.min(100, (x / ymax) * 100))}%` }} />
          </div>
        ))}
        <div className="rb-limit" style={{ bottom: `${Math.min(100, (limit / ymax) * 100)}%` }}><span>Limit</span></div>
      </div>
      <div className="vc-axis" style={{ marginTop: 6 }}><span>{dateLabel(dayLabelTs(r, 0))}</span><span>Today</span></div>
    </div>
  );
}
