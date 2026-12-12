import { useEffect, useState } from "react";
import { api } from "../api";
import { Badge, Cells, Chevron, Credit, Disclaimer, Gate, Skeleton, Top, ringDays } from "../components/ui";
import { activeRings, weekCompare, weekEndIndex } from "../metrics";
import { breaksInWeek, causeSentence } from "../breaks";
import { RULE_LABEL, focusToken } from "../copy";
import { MINUS, RING_NAME, dateLabel, usd } from "../format";
import { useStore } from "../store";
import type { Narration, Review } from "../types";

export default function Digest({ week }: { week?: number }) {
  return <Gate>{(r) => (r.weeks.length === 0 ? <NoWeeks /> : <View r={r} week={week} />)}</Gate>;
}

/** A wallet with no history yet has no week to review. Say so instead of failing. */
function NoWeeks() {
  return (
    <>
      <Top back={{ to: "/insights", label: "Insights" }} />
      <main className="pad" style={{ paddingTop: 4 }}>
        <h1 className="h1 in">No week to review yet. <span className="dim">Phron needs at least one full week of activity in this wallet.</span></h1>
        <Credit show={["data"]} />
        <Disclaimer />
      </main>
    </>
  );
}

const signed = (n: number) => (Math.abs(n) < 0.005 ? "$0.00" : n < 0 ? `${MINUS}${usd(Math.abs(n))}` : `+${usd(n)}`);
const tone = (n: number) => (n > 0.005 ? "var(--ok-ink)" : "var(--ink)");

function View({ r, week }: { r: Review; week?: number }) {
  const { address, isSample } = useStore();
  const [idx, setIdx] = useState(week != null && Number.isInteger(week) && week >= 0 && week < r.weeks.length ? week : r.weeks.length - 1);
  const [nar, setNar] = useState<Narration | "loading" | null>("loading");
  const w = r.weeks[idx];
  const x = w.result;
  const latest = idx === r.weeks.length - 1;
  // The newest week is counted to today, exactly like Home, so the two screens always agree. Older weeks end at their own midnight.
  const end = weekEndIndex(r, idx);
  const rings = activeRings(r);
  const days = ringDays(r, end);
  const cmp = weekCompare(r, end);
  const slipped = cmp.known - cmp.kept;
  const diff = cmp.prev ? cmp.kept - cmp.prev.kept : null;
  const lastDay = dateLabel(w.endTs - 1);
  const period = latest ? "in the last 7 days" : `in the week of ${dateLabel(w.startTs)} to ${lastDay}`;
  const focus = focusToken(r);
  const started = breaksInWeek(r, idx).slice(0, 4);
  const added = x.inflowsUsd - x.outflowsUsd;
  const delta = x.endValueUsd - x.startValueUsd;
  const quiet = Math.abs(x.performanceUsd) < 0.005 && w.swaps === 0 && Math.abs(added) < 0.005;
  const nowDiffers = latest && Math.abs(r.now.totalUsd - x.endValueUsd) > Math.max(1, r.now.totalUsd * 0.02);

  useEffect(() => {
    if (!address) return;
    let live = true;
    api.narration(address).then((n) => live && setNar(n)).catch(() => live && setNar(null));
    return () => { live = false; };
  }, [address]);

  return (
    <>
      <Top back={{ to: "/insights", label: "Insights" }} />
      <main className="pad" style={{ paddingTop: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Badge tone="mute">{isSample ? "Sample wallet" : "Weekly review"}</Badge>
          <label className="cap" htmlFor="wk" style={{ marginLeft: "auto" }}>Week of</label>
          <select id="wk" value={idx} onChange={(e) => setIdx(Number(e.target.value))} style={{ height: 36, border: 0, borderRadius: 8, background: "var(--surface2)", padding: "0 8px", font: "inherit", fontSize: 13, color: "var(--ink)" }}>
            {r.weeks.map((wk, i) => (
              <option key={wk.startTs} value={i}>{dateLabel(wk.startTs)} to {dateLabel(wk.endTs - 1)}{wk.swaps ? ` (${wk.swaps} ${wk.swaps === 1 ? "trade" : "trades"})` : ""}</option>
            ))}
          </select>
        </div>

        <div className="in" style={{ ["--i" as string]: 0, marginTop: 12 }}>
          <h1 className="h1 statement" style={{ margin: 0, textWrap: "balance" }}>
            {cmp.known === 0 ? "No rule could be checked." : <><span className="num">{cmp.kept} of {cmp.known}</span> rule-days kept.</>}{" "}
            <span className="dim">{cmp.known === 0 ? "Phron has no data for these days." : slipped > 0 ? <><span style={{ whiteSpace: "nowrap" }}>{slipped} slipped</span> {period}.</> : `Nothing slipped ${period}.`}</span>
          </h1>
          {diff != null && cmp.known > 0 && (
            <p style={{ margin: "8px 0 0", fontSize: 15, lineHeight: "22px", color: "var(--ink2)" }}>
              {diff > 0 ? <b style={{ color: "var(--ok-ink)", fontWeight: 500 }}>Up {diff}</b> : diff < 0 ? <b style={{ color: "var(--bad-ink)", fontWeight: 500 }}>Down {-diff}</b> : <b style={{ fontWeight: 500 }}>The same</b>} on the week before ({cmp.prev!.kept} of {cmp.prev!.known}).
            </p>
          )}
        </div>

        <div className="panel in" style={{ ["--i" as string]: 1, marginTop: 16 }}>
          {rings.map((k) => {
            const d = days[k];
            const kept = d.filter((s) => s === "ok").length;
            const known = d.filter((s) => s !== "unknown").length;
            return (
              <div key={k} className="row" style={{ minHeight: 48 }}>
                <span className="grow1 rt" style={{ fontWeight: 400, color: "var(--ink2)" }}>{RING_NAME[k]}</span>
                <Cells days={d} label={`${RING_NAME[k]}: ${kept} of ${known || 7} days kept`} />
                <span className="num rt" style={{ width: 36, textAlign: "right" }}>{known ? `${kept}/${known}` : "n/a"}</span>
              </div>
            );
          })}
        </div>

        {started.length > 0 && (
          <section className="in" style={{ ["--i" as string]: 2, marginTop: 24 }}>
            <h2 className="sec" style={{ marginBottom: 8 }}>What started this week</h2>
            <div className="panel">
              {started.map((b) => (
                <a key={`${b.rule}:${b.token ?? ""}:${b.ts}`} className="row" href={`#/rules/${b.rule}`} style={{ minHeight: 60 }}>
                  <div className="grow1">
                    <div className="rt">{RULE_LABEL[b.rule].name}{b.symbol ? `, ${b.symbol}` : ""}</div>
                    <div className="rs">{dateLabel(b.ts)}. {causeSentence(b)}</div>
                  </div>
                  <Chevron />
                </a>
              ))}
            </div>
          </section>
        )}

        <section className="card in" style={{ ["--i" as string]: 2, marginTop: 16, padding: 16 }} aria-live="polite">
          <div className="cap" style={{ marginBottom: 8 }}>In plain words</div>
          {!latest ? <p className="cap" style={{ margin: 0 }}>The written note covers the newest week only. The numbers for this week are on this page.</p> :
            nar === "loading" ? (<><Skeleton h={14} /><Skeleton h={14} w="92%" mt={8} /></>) :
            nar ? (<><p style={{ margin: 0, fontSize: 15, lineHeight: "22px", color: "var(--ink2)", maxWidth: "62ch", textWrap: "pretty" }}>{nar.text}</p>
              <div style={{ marginTop: 10 }}><Badge tone="mute">{nar.source === "claude" ? "Written by Claude from verified numbers" : "Plain summary"}</Badge></div></>) :
              <p className="cap" style={{ margin: 0 }}>The written summary is not available right now. The numbers below are.</p>}
        </section>

        <h2 className="sec" style={{ marginTop: 32 }}>What the money did</h2>
        <div className="in" style={{ ["--i" as string]: 3, marginTop: 8 }}>
          <div className="lbl sub" style={{ fontWeight: 400 }}>Worth at the end of {lastDay}</div>
          <div className="big">{usd(x.endValueUsd)}</div>
          <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: "22px", color: "var(--ink2)" }}>
            {quiet ? "A quiet week. Nothing moved beyond price changes." : (
              <>{delta >= 0 ? "Up" : "Down"} {usd(Math.abs(delta))} over the week.{Math.abs(added) >= 0.005 ? <> You {added > 0 ? "added" : "withdrew"} {usd(Math.abs(added))}, and your holdings {x.performanceUsd >= 0 ? "gained" : "lost"} {usd(Math.abs(x.performanceUsd))}.</> : <> Your holdings {x.performanceUsd >= 0 ? "gained" : "lost"} {usd(Math.abs(x.performanceUsd))}.</>}</>
            )}
          </p>
          {nowDiffers && (
            <p className="cap" style={{ margin: "6px 0 0" }}>Worth now is {usd(r.now.totalUsd)}. This review stops at the end of {lastDay}, so newer trades and today's prices are not in it.</p>
          )}
        </div>

        <div className="panel in" style={{ ["--i" as string]: 3, marginTop: 16, display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))" }}>
          {[
            { k: "Start", v: usd(x.startValueUsd), c: undefined },
            { k: "Added", v: signed(added), c: added > 0.005 ? "var(--ok-ink)" : undefined },
            { k: "Holdings", v: signed(x.performanceUsd), c: undefined },
            { k: "End", v: usd(x.endValueUsd), c: undefined },
          ].map((c, i) => (
            <div key={c.k} style={{ padding: 12, borderLeft: i ? "1px solid var(--line)" : undefined, background: i === 3 ? "var(--surface)" : undefined }}>
              <div className="rs">{c.k}</div><div className="num rt" style={{ fontSize: 15, color: c.c }}>{c.v}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 32 }}><h2 className="sec">Versus holding</h2><Badge tone="mute">Hindsight</Badge></div>
        <p className="cap" style={{ margin: "2px 0 8px" }}>What would have happened if you had made no trades. This looks back, so it is not a forecast or a verdict.</p>
        <div className="panel">
          {[
            { k: "If you had changed nothing", v: x.marketEffectUsd, b: false },
            { k: "Your trades, before costs", v: x.tradingEffectBeforeCostsUsd, b: false },
            { k: "Swap costs", v: -x.executionCostUsd, b: false },
            { k: "Net result", v: x.performanceUsd, b: true },
          ].map((row) => (
            <div key={row.k} className="row" style={{ minHeight: 44 }}>
              <span className="grow1 rt" style={{ fontWeight: row.b ? 500 : 400, color: "var(--ink2)" }}>{row.k}</span>
              <span className="num rt" style={{ color: tone(row.v) }}>{signed(row.v)}</span>
            </div>
          ))}
        </div>
        {w.swaps === 0 && <p className="cap" style={{ margin: "8px 0 0" }}>No trades were found in this week, so the comparison is just the market.</p>}

        <h2 className="sec" style={{ marginTop: 32 }}>Locked in and on paper</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2,minmax(0,1fr))", gap: 8, marginTop: 8 }}>
          <div className="card" style={{ padding: "14px 16px" }}><div className="rs">Locked in</div><div className="num" style={{ fontSize: 24, lineHeight: "28px", fontWeight: 500, color: tone(w.pnl.lockedInUsd), letterSpacing: "-.03em" }}>{signed(w.pnl.lockedInUsd)}</div><div className="rs" style={{ marginTop: 2 }}>From what you sold</div></div>
          <div className="card" style={{ padding: "14px 16px" }}><div className="rs">On paper</div><div className="num" style={{ fontSize: 24, lineHeight: "28px", fontWeight: 500, color: "var(--ink)", letterSpacing: "-.03em" }}>{signed(w.pnl.onPaperUsd)}</div><div className="rs" style={{ marginTop: 2 }}>Tokens you still hold</div></div>
        </div>

        {x.unpriced.length > 0 && (
          <div className="note" style={{ marginTop: 16 }}>Left out of this week because no price was found: {x.unpriced.map((u) => `${u.symbol ?? "unknown"} (${u.reason})`).join(", ")}.</div>
        )}

        {focus && <a className="btn btn-primary" style={{ marginTop: 24 }} href={`#/options/${focus.token}`}>See options for {focus.symbol ?? "this token"}</a>}

        <details style={{ marginTop: 16 }}>
          <summary className="rt" style={{ cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", fontWeight: 500 }}>How these numbers are made</summary>
          <ul className="cap" style={{ margin: "4px 0 0", paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
            {r.dataNotes.map((n) => <li key={n}>{n}</li>)}
            <li>Phron calculates every figure itself. Claude only rewrites the verified numbers into sentences and is checked against them.</li>
          </ul>
        </details>
        <Credit show={["data", "quotes"]} note="Prices, balances and trade history." />
        <Disclaimer />
      </main>
    </>
  );
}
