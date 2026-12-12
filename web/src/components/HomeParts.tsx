import { Badge, Chevron } from "./ui";
import { RULE_LABEL, RULE_ORDER, limitText } from "../copy";
import { RULE_RING, dateLabel, usd, weekday } from "../format";
import { dayLabelTs, exitSummary, dayState, streaks, weekCompare } from "../metrics";
import { CountUp } from "./ui";
import type { Review, Ring } from "../types";

const dayOfMonth = (ts: number) => new Date(ts * 1000).getUTCDate();
const STATE_WORD = { ok: "kept", breach: "broken", unknown: "no data" } as const;

/** The seven days of the current window, one circle each. Tap a day to see how each rule did on it. */
export function WeekStrip({ r, end, sel, onPick }: { r: Review; end: number; sel: number; onPick: (i: number) => void }) {
  const lo = Math.max(0, end - 6);
  const idx = Array.from({ length: end - lo + 1 }, (_, k) => lo + k);
  return (
    <div className="weekstrip" role="group" aria-label="The last seven days">
      {idx.map((i, k) => {
        const s = dayState(r, i);
        const ts = dayLabelTs(r, i);
        return (
          <div key={i} className="wd in" style={{ ["--i" as string]: 1 + k * 0.6 }}>
            <span className="wl" aria-hidden="true">{weekday(ts).charAt(0)}</span>
            <button
              className={`wc wc-${s}${i === sel ? " sel" : ""}${i === r.dayTs.length - 1 ? " today" : ""}`}
              aria-pressed={i === sel}
              aria-label={`${weekday(ts)} ${dateLabel(ts)}: ${STATE_WORD[s]}`}
              onClick={() => onPick(i)}
            >{dayOfMonth(ts)}</button>
          </div>
        );
      })}
    </div>
  );
}

/** Three numbers worth a glance: this week against the last, the clean streak, and what you could really sell for. */
export function StatTiles({ r, end, live }: { r: Review; end: number; live: boolean }) {
  const w = weekCompare(r, end);
  const st = streaks(r, end);
  const ex = exitSummary(r);
  const diff = w.prev ? w.kept - w.prev.kept : null;
  const gap = ex.paper - ex.exit;
  const num = (n: number) => (live ? <CountUp value={n} /> : <span className="num">{n}</span>);
  return (
    <div className="stats">
      <div className="stat in" style={{ ["--i" as string]: 3 }}>
        <div className="sl">This week</div>
        <div className="sv">{num(w.kept)} <span className="sv-of">of {w.known}</span></div>
        <div className="ss">
          {diff == null ? "Not enough history to compare yet" : diff > 0 ? <><b className="up">Up {diff}</b> on the week before</> : diff < 0 ? <><b className="down">Down {-diff}</b> on the week before</> : "Same as the week before"}
        </div>
      </div>
      <div className="stat in" style={{ ["--i" as string]: 3.6 }}>
        <div className="sl">Clean streak</div>
        <div className="sv">{num(st.current)} <span className="sv-of">{st.current === 1 ? "day" : "days"}</span></div>
        <div className="ss">{st.best === 0 ? "No clean day yet in this history" : `Best so far: ${st.best} ${st.best === 1 ? "day" : "days"}`}</div>
      </div>
      <div className="stat in" style={{ ["--i" as string]: 4.2 }}>
        <div className="sl">If you sold it all</div>
        <div className="sv num">{usd(ex.exit)}</div>
        <div className="ss">
          of {usd(ex.paper)} on paper{gap > 0.5 ? <>, {usd(gap)} less</> : null}
          {ex.noRoute > 0 ? <>. {ex.noRoute} {ex.noRoute === 1 ? "token has" : "tokens have"} no sell route.</> : null}
        </div>
      </div>
    </div>
  );
}

const RING_BLURB: Record<string, string> = {
  allocation: "How much of your wallet sits in one place: your biggest token and your USDC cushion.",
  exposure: "What you hold, not how much: how new a token is and how few wallets own most of it.",
  exitReady: "Whether you could actually leave: what it would cost to sell a whole position.",
  habits: "What you do, not what you hold: how often you swap and how large your trades are.",
};

/** One ring opened up: the rules that make it, and how each did across the last seven days. */
export function RingDetail({ r, ring, end }: { r: Review; ring: Ring; end: number }) {
  const lo = Math.max(0, end - 6);
  const idx = Array.from({ length: end - lo + 1 }, (_, k) => lo + k);
  const rules = RULE_ORDER.filter((k) => r.rules[k] != null && RULE_RING[k] === ring);
  return (
    <div>
      <p className="cap" style={{ margin: "0 0 12px" }}>{RING_BLURB[ring]}</p>
      <div className="panel">
        {rules.length === 0 && <div className="row" style={{ minHeight: 56 }}><div className="grow1 rs">No rule in this ring is switched on.</div></div>}
        {rules.map((k) => {
          const days = r.ruleHistories.find((h) => h.rule === k)?.days ?? [];
          const meta = RULE_LABEL[k];
          const lim = limitText(k, r.rules[k] as number);
          return (
            <a key={k} className="row sheetrow" href={`#/rules/${k}`}>
              <div className="grow1">
                <div className="rt">{meta.name}</div>
                <div className="rs">{lim}</div>
                <div className="minicells" role="img" aria-label={`Last seven days: ${idx.map((i) => (days[i] === "ok" ? "kept" : days[i] === "breach" ? "broken" : "no data")).join(", ")}`}>
                  {idx.map((i) => <span key={i} className={`cell ${days[i] === "ok" ? "c-k" : days[i] === "breach" ? "c-b" : "c-u"}`} />)}
                </div>
              </div>
              <span className="sub chev">›</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

/** How each of the five rules did on one day: Kept, Broken, or No data. Each row opens that rule's own page. */
export function DayRules({ r, i }: { r: Review; i: number }) {
  return (
    <div className="panel">
      {RULE_ORDER.filter((k) => r.rules[k] != null).map((k) => {
        const st = r.ruleHistories.find((h) => h.rule === k)?.days[i] ?? "unknown";
        const meta = RULE_LABEL[k];
        const lim = limitText(k, r.rules[k] as number);
        return (
          <a key={k} className="row" href={`#/rules/${k}`} style={{ minHeight: 56 }}>
            <div className="grow1"><div className="rt">{meta.name}</div><div className="rs">{lim}</div></div>
            <Badge tone={st === "ok" ? "ok" : st === "breach" ? "bad" : "mute"}>{st === "ok" ? "Kept" : st === "breach" ? "Broken" : "No data"}</Badge>
            <span className="sub chev">›</span>
          </a>
        );
      })}
    </div>
  );
}

/**
 * A heads-up that can cover many tokens. One token reads as a plain note; several fold into one line that opens to the list,
 * so a wallet with fifteen dormant tokens does not push everything else off the screen.
 */
export function NoteGroup({ text, summary, rows }: { text: string; summary: string; rows: { key: string; to: string; left: string; right: string }[] }) {
  if (rows.length <= 1) return <div className="note warn">{text}</div>;
  return (
    <details className="note warn grp">
      <summary><span>{summary}</span><Chevron /></summary>
      <div className="grpkids">
        {rows.map((x) => (
          <a key={x.key} className="grprow" href={`#${x.to}`}><span className="grow1">{x.left}</span><span className="num">{x.right}</span></a>
        ))}
      </div>
    </details>
  );
}
