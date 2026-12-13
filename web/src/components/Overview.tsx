import { exitSummary, dayLabelTs, dayState } from "../metrics";
import { SMALL_MOVE, headline } from "../money";
import { MINUS, dateLabel, usd, weekday } from "../format";
import type { Review, Week } from "../types";

/** The pieces of the Overview: a grid of soft cards, each with one big figure and what it needs to be read. */

const signed = (n: number) => usd(n, { sign: true, cents: true });
const tone = (n: number) => (n > 0.005 ? "var(--ok-ink)" : n < -0.005 ? "var(--bad-ink)" : "var(--ink)");
const WORD = { ok: "kept", breach: "broken", unknown: "no data" } as const;

/** The week's money, set large. The heading still reads as one sentence. */
export function Hero({ week, broken }: { week: Week; broken: number }) {
  const p = week.result.performanceUsd;
  const flat = Math.abs(p) < SMALL_MOVE;
  const r = week.result;
  return (
    <section className="bc lead in" style={{ ["--i" as string]: 0 }}>
      <div className="bc-head">
        <span className="bc-title">{dateLabel(week.startTs)} to today</span>
        <span className={broken > 0 ? "badge b-bad" : "badge b-ok"}>{broken > 0 ? `${broken} ${broken === 1 ? "rule" : "rules"} broken` : "Within your rules"}</span>
      </div>
      <h1 className="leadh">
        {flat ? headline(p) : (
          <>
            <span className="leadlab">Your holdings {p > 0 ? "gained" : "lost"} this week</span>{" "}
            <span className="leadbig num" style={{ color: tone(p) }}>{usd(Math.abs(p), { cents: true })}</span>
          </>
        )}
      </h1>
      {/* what came and went is in the chips below, so the line only has to say it is not counted */}
      <p className="bc-note">
        Worth {usd(r.startValueUsd, { cents: true })} on {dateLabel(week.startTs)}, {usd(r.endValueUsd, { cents: true })} now.
        {r.inflowsUsd >= 0.005 || r.outflowsUsd >= 0.005 ? " Money added or taken out is not counted as gain or loss." : ""}
      </p>
      <div className="chipline">
        <span className="pill">{week.swaps} {week.swaps === 1 ? "swap" : "swaps"}</span>
        {r.inflowsUsd >= 0.005 && <span className="pill">{usd(r.inflowsUsd)} added</span>}
        {r.outflowsUsd >= 0.005 && <span className="pill">{usd(r.outflowsUsd)} taken out</span>}
      </div>
      <a className="btn btn-primary lead-btn" href="#/digest">Read the weekly review</a>
    </section>
  );
}

const Mark = ({ state }: { state: "ok" | "breach" | "unknown" }) => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {state === "ok" ? <path d="m4 9.5 3.2 3.2L14 6" /> : state === "breach" ? <path d="m5.5 5.5 7 7m0-7-7 7" /> : null}
  </svg>
);

/** Seven days as circles: a tick for a day every rule held, a cross for a day one broke, a dashed ring for no data. */
export function DayDots({ r, end, onPick }: { r: Review; end: number; onPick: (i: number) => void }) {
  const latest = r.dayTs.length - 1;
  const idx = Array.from({ length: Math.min(7, r.dayTs.length) }, (_, k) => end - Math.min(7, r.dayTs.length) + 1 + k);
  return (
    <div className="daydots" role="group" aria-label="Seven days">
      {idx.map((i) => {
        const s = dayState(r, i);
        const ts = dayLabelTs(r, i);
        return (
          <button key={i} type="button" className={`daydot dd-${s}${i === latest ? " today" : ""}`} onClick={() => onPick(i)} aria-label={`${weekday(ts)} ${dateLabel(ts)}: ${WORD[s]}`} aria-haspopup="dialog">
            <span className="dd-c"><Mark state={s} /></span>
            <span className="dd-l" aria-hidden="true">{weekday(ts).charAt(0)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Two figures worth a glance beside the headline. */
export function Tiles({ r, week, streak, best }: { r: Review; week: Week; streak: number; best: number }) {
  const ex = exitSummary(r);
  const x = week.result;
  const traded = week.swaps > 0;
  const trading = x.tradingEffectBeforeCostsUsd;
  return (
    <div className="tiles">
      <a className="bc tile in" style={{ ["--i" as string]: 2 }} href="#/portfolio">
        <span className="bc-title">If you sold it all today</span>
        <span className="tile-v num">{usd(ex.exit)}</span>
        <span className="bc-note">of {usd(ex.paper)} on paper{ex.noRoute > 0 ? `, ${ex.noRoute} with no sell route` : ""}</span>
      </a>
      {traded ? (
        <a className="bc tile in" style={{ ["--i" as string]: 3 }} href="#/digest">
          <span className="bc-title">Your trades, in hindsight</span>
          <span className="tile-v num" style={{ color: tone(trading) }}>{signed(trading)}</span>
          <span className="bc-note">before costs. Changing nothing: {x.marketEffectUsd < 0 ? MINUS : "+"}{usd(Math.abs(x.marketEffectUsd), { cents: true })}</span>
        </a>
      ) : (
        <div className="bc tile in" style={{ ["--i" as string]: 3 }}>
          <span className="bc-title">Clean streak</span>
          <span className="tile-v num">{streak} {streak === 1 ? "day" : "days"}</span>
          <span className="bc-note">{best === 0 ? "No clean day yet in this history" : `Best so far: ${best} ${best === 1 ? "day" : "days"}`}</span>
        </div>
      )}
    </div>
  );
}
