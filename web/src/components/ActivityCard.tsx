import { useState } from "react";
import { activityRows, type ActivityKind } from "../activity";
import { dateLabel, weekday } from "../format";
import type { Review } from "../types";

const FILTERS: { id: "all" | "rules" | "trade" | "money"; label: string; kinds: ActivityKind[] }[] = [
  { id: "all", label: "All", kinds: ["break", "fixed", "trade", "money"] },
  { id: "rules", label: "Rules", kinds: ["break", "fixed"] },
  { id: "trade", label: "Trades", kinds: ["trade"] },
  { id: "money", label: "Money in and out", kinds: ["money"] },
];
const FIRST = 8, STEP = 20;

/** What happened in the wallet, as a table you can narrow down. The date is written once for each day. */
export function ActivityCard({ r }: { r: Review }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [limit, setLimit] = useState(FIRST);
  const all = activityRows(r);
  const kinds = FILTERS.find((f) => f.id === filter)!.kinds;
  const rows = all.filter((x) => kinds.includes(x.kind));
  const shown = rows.slice(0, limit);
  let lastDay = "";

  return (
    <section className="card activity" aria-labelledby="activity-h">
      <div className="act-head">
        <h2 className="sec" id="activity-h">Activity</h2>
        <div className="chips" role="group" aria-label="Show">
          {FILTERS.map((f) => {
            const n = all.filter((x) => f.kinds.includes(x.kind)).length;
            return (
              <button key={f.id} type="button" className={filter === f.id ? "chip on" : "chip"} aria-pressed={filter === f.id} disabled={n === 0 && f.id !== "all"} onClick={() => { setFilter(f.id); setLimit(FIRST); }}>
                {f.label} <span className="num">{n}</span>
              </button>
            );
          })}
        </div>
      </div>
      {all.length === 0 ? (
        <p className="act-empty">Nothing yet. Rule changes and trades show up here as Phron sees them.</p>
      ) : (
        <ul className="act-list">
          {shown.map((x) => {
            const d = `${weekday(x.ts)}, ${dateLabel(x.ts)}`;
            const first = d !== lastDay;
            lastDay = d;
            return (
              <li key={x.key} className={first ? "act-row newday" : "act-row"}>
                <span className="act-date">{first ? d : <span className="sr">{d}</span>}</span>
                <i className={`act-mark ${x.kind}`} aria-hidden="true" />
                <span className="act-title">{x.rule ? <a href={`#/rules/${x.rule}`}>{x.title}</a> : x.title}</span>
                <span className="act-amt num">{x.amount ?? ""}</span>
                <span className="act-link">{x.tx && <a href={`https://solscan.io/tx/${x.tx}`} target="_blank" rel="noopener noreferrer" aria-label={`View the transaction: ${x.title}`}>View</a>}</span>
              </li>
            );
          })}
        </ul>
      )}
      {rows.length > FIRST && (
        <button type="button" className="act-more" onClick={() => setLimit(limit >= rows.length ? FIRST : limit + STEP)}>
          {limit >= rows.length ? "Show less" : `Show ${Math.min(STEP, rows.length - limit)} more of ${rows.length - limit}`}
        </button>
      )}
    </section>
  );
}
