import { useEffect, useRef, useState } from "react";
import { useOrbit } from "../landingMotion";
import { Badge, Chevron, CountUp, Credit, Disclaimer, Gate, Legend, Rings, Top, lastSevenTs, ringDays } from "../components/ui";
import { causeShort, openBreak } from "../breaks";
import { headroom } from "../headroom";
import { RULE_LABEL, RULE_ORDER, focusToken, groupLooks, nameList, needsALook, staleSummary } from "../copy";
import { RING_COLOR, RING_NAME, ago, dateLabel, usd, weekday } from "../format";
import { Scrubber } from "../components/Scrubber";
import { activeRings, dayLabelTs } from "../metrics";
import { DayRules, NoteGroup, RingDetail, StatTiles, WeekStrip } from "../components/HomeParts";
import { Sheet } from "../components/Sheet";
import type { Review, Ring, RuleKey } from "../types";


export default function Home() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

function View({ r }: { r: Review }) {
  const [hot, setHot] = useState<Ring | null>(null);
  const orbit = useRef<HTMLDivElement>(null);
  useOrbit(orbit, 30);
  const [ringKind, setRingKind] = useState<Ring>("allocation");
  const [ringOpen, setRingOpen] = useState(false);
  const latest = r.dayTs.length - 1;
  const [end, setEnd] = useState(latest);
  const [playing, setPlaying] = useState(false);
  const [selDay, setSelDay] = useState<number | null>(null); // a day circle the person tapped, for the per-rule breakdown
  const sel = selDay ?? end;
  const showDay = selDay != null || end !== latest;
  const isNow = end === latest;
  const rings = activeRings(r);
  const days = ringDays(r, end);
  const ts = lastSevenTs(r, end);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setEnd((e) => Math.min(latest, e + 1)), 150);
    return () => window.clearInterval(t);
  }, [playing, latest]);
  useEffect(() => { if (playing && end >= latest) setPlaying(false); }, [playing, end, latest]);
  const scrub = (i: number) => { setPlaying(false); setSelDay(null); setEnd(i); };
  const pick = (i: number) => { setPlaying(false); setSelDay((c) => (c === i ? null : i)); };
  const play = () => { if (!playing && end >= latest) setEnd(Math.min(6, latest)); setPlaying((p) => !p); };
  const looks = needsALook(r);
  const focus = focusToken(r);
  const known = rings.reduce((n, k) => n + days[k].filter((d) => d !== "unknown").length, 0);
  const kept = rings.reduce((n, k) => n + days[k].filter((d) => d === "ok").length, 0);
  const unknown = rings.reduce((n, k) => n + days[k].filter((d) => d === "unknown").length, 0);
  const slipped = known - kept;
  const groups = groupLooks(looks);
  const room = headroom(r).slice(0, 3);
  // "did the market do this, or did I?" for a break that is still running
  const why = (rule: RuleKey, token?: string) => { const b = openBreak(r, rule, token); return b ? causeShort(r, b) : null; };
  const stale = staleSummary(r);
  // "no sell route" already has its own row above when the exit-cost rule is on; only say it here for tokens that row does not cover
  const covered = new Set(looks.filter((l) => l.variant === "no_route").map((l) => l.token));
  const routeNotes = r.observations.filter((o) => o.kind === "no_route" && o.token && !covered.has(o.token));
  const noData = r.now.holdings.length === 0 && r.now.unpriced.length === 0;

  return (
    <>
      <Top />
      <main className="pad wide home">
        {noData ? (
          <>
            <h1 className="h1">Nothing to check yet. <span className="dim">This wallet holds no tokens.</span></h1>
            <p className="cap" style={{ marginTop: 12 }}>Add something to the wallet, or open a different address. Phron only reads public data.</p>
          </>
        ) : (
          isNow ? (
            <h1 className="h1 statement in" style={{ ["--i" as string]: 0 }}>
              <CountUp value={kept} /> of {known} rule-days kept.{" "}
              <span className="dim">
                {slipped > 0 ? <><span style={{ whiteSpace: "nowrap" }}><CountUp value={slipped} /> slipped</span> in the last 7 days.</> : unknown > 0 ? `${unknown} have no data yet.` : "Nothing slipped."}
              </span>
            </h1>
          ) : (
            <>
              <h1 className="h1 statement">
                {known === 0 ? "No rule was checked." : <><span className="num">{kept} of {known}</span> rule-days kept.</>}{" "}
                <span className="dim">{known === 0 ? "Phron has no data for these days." : "Looking back at"} the 7 days to {weekday(ts[ts.length - 1])}, {dateLabel(ts[ts.length - 1])}.</span>
              </h1>
              <button className="linkbtn rt" style={{ minHeight: 44 }} onClick={() => scrub(latest)}>Back to today</button>
            </>
          )
        )}

        {!noData && (
          <>
            <WeekStrip r={r} end={end} sel={sel} onPick={pick} />
            <StatTiles r={r} end={end} live={isNow} />
          </>
        )}

        <div className="cols">
        <div className="col-l">
        <section className="card in ringcard" style={{ ["--i" as string]: 1, padding: 20 }}>
          <div className="ringrow">
            <div className="ring3d" ref={orbit}><Rings days={days} labelTs={ts} size={168} hot={hot} layered /></div>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
              {rings.map((k) => {
                const kk = days[k].filter((d) => d === "ok").length;
                const kn = days[k].filter((d) => d !== "unknown").length;
                return (
                  <button key={k} type="button" className="legrow legbtn" aria-haspopup="dialog" onClick={() => { setRingKind(k); setRingOpen(true); }} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(k)} onBlur={() => setHot(null)}>
                    <span style={{ flex: "none", width: 8, height: 8, marginTop: 6, borderRadius: "50%", background: RING_COLOR[k] }} />
                    <div>
                      <div className="rt">{RING_NAME[k]}</div>
                      <div className="rs num">{kn === 0 ? "No data yet" : `${kk} of ${kn} ${kn === 1 ? "day" : "days"}`}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <Legend />
        </section>
        <div className="home-actions">
        {focus && isNow && (
          <a className="btn btn-primary in" style={{ ["--i" as string]: 4, marginTop: 12 }} href={`#/options/${focus.token}`}>See options for {focus.symbol ?? "this token"}</a>
        )}
        {!noData && isNow && <a className="row in" style={{ ["--i" as string]: 5, marginTop: 8, padding: "0 4px", minHeight: 44, borderRadius: 10 }} href="#/digest">
          <span className="grow1 rs" style={{ fontSize: 13 }}>Worth now <b className="num" style={{ color: "var(--ink)", fontWeight: 500 }}>{usd(r.now.totalUsd)}</b></span>
          <span className="rt" style={{ fontSize: 13, color: "var(--blue)" }}>Read this week's review</span>
        </a>}
        </div>
        </div>
        <div className="col-r">
        {!noData && showDay && (
          <section>
            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
              <h2 className="sec">{sel === latest ? "Today" : `${weekday(dayLabelTs(r, sel))}, ${dateLabel(dayLabelTs(r, sel))}`}</h2>
              <span className="cap">How each rule did {sel === latest ? "today" : "that day"}</span>
            </div>
            <DayRules r={r} i={sel} />
            {sel !== latest && <div className="note" style={{ marginTop: 12 }}>Earlier days are rebuilt from your trades and balances. Holder and exit data are only known for days Phron saved a check, so those days stay grey.</div>}
          </section>
        )}
        {!noData && !showDay && <section className="in" style={{ ["--i" as string]: 2 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
            <h2 className="sec">{looks.length ? "Needs a look" : "All within your rules"}</h2>
            <span className="cap">Updated {ago(r.generatedAt)}</span>
          </div>
          {looks.length > 0 ? (
            <div className="panel">
              {groups.map((g) => g.items.length === 1 ? (
                <a key={g.key} className="row" href={`#${g.to}`} style={{ minHeight: 56 }}>
                  <div className="grow1"><div className="rt">{g.title}</div><div className="rs">{g.items[0].then ? `${g.sub}. ${g.items[0].then}` : g.sub}</div>{why(g.items[0].rule, g.items[0].token) && <div className="rs why">{why(g.items[0].rule, g.items[0].token)}</div>}</div>
                  <Badge tone={g.tone}>{RING_NAME[g.ring]}</Badge>
                  <Chevron />
                </a>
              ) : (
                <details key={g.key} className="lookgrp">
                  <summary className="row" style={{ minHeight: 56 }}>
                    <div className="grow1"><div className="rt">{g.title}</div><div className="rs">{g.sub}</div></div>
                    <Badge tone={g.tone}>{RING_NAME[g.ring]}</Badge>
                    <Chevron />
                  </summary>
                  <div className="lookkids">
                    {g.items.map((i) => (
                      <a key={i.key} className="row" href={`#${i.to}`}><span className="grow1"><span className="rt">{i.name}</span>{i.then && <span className="rs" style={{ display: "block" }}>{i.then}</span>}{why(i.rule, i.token) && <span className="rs why" style={{ display: "block" }}>{why(i.rule, i.token)}</span>}</span><span className="rs num">{i.detail}</span><Chevron /></a>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className="note">Every rule you set is within its limit today.</div>
          )}
        </section>}

        {!showDay && (stale.n > 0 || routeNotes.length > 0) && (
          <section className="in" style={{ ["--i" as string]: 3, marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {stale.n > 0 && (
              <NoteGroup
                text={`${stale.rows[0].name} has not traded for ${stale.rows[0].days} days, so its ${usd(stale.rows[0].usd)} is the last known price, not a current one.`}
                summary={`${stale.n} tokens have not traded for over a week. Their ${usd(stale.totalUsd)} is the last known price, not a current one.`}
                rows={stale.rows.map((x) => ({ key: x.token, to: `/token/${x.token}`, left: x.name, right: `${x.days} days, ${usd(x.usd)}` }))}
              />
            )}
            {routeNotes.length > 0 && (
              <NoteGroup
                text={routeNotes[0].text}
                summary={`${routeNotes.length} tokens have no sell route found right now. Paper value is not exit value.`}
                rows={routeNotes.map((o) => ({ key: o.token ?? "", to: `/token/${o.token}`, left: o.symbol ?? "An unknown token", right: usd(o.values?.paperUsd ?? 0) }))}
              />
            )}
          </section>
        )}
        {!showDay && r.now.unpriced.length > 0 && (
          <div className="note in" style={{ ["--i" as string]: 3, marginTop: 8 }}>
            {r.now.unpriced.length} {r.now.unpriced.length === 1 ? "token has" : "tokens have"} no price ({nameList(r.now.unpriced.map((u) => u.symbol ?? "an unknown token"))}), so {r.now.unpriced.length === 1 ? "it is" : "they are"} left out of every total.
          </div>
        )}

        {!showDay && isNow && room.length > 0 && (
          <section className="in" style={{ ["--i" as string]: 4, marginTop: 20 }}>
            <h2 className="sec" style={{ marginBottom: 8 }}>Room before a limit</h2>
            <div className="panel">
              {room.map((x) => (
                <a key={x.key} className="row" href={x.token ? `#/token/${x.token}` : `#/rules/${x.rule}`} style={{ minHeight: 56 }}>
                  <div className="grow1"><div className="rt">{x.title}</div><div className="rs">{x.detail}</div></div>
                  {x.near && <Badge tone="warn">Close</Badge>}
                  <Chevron />
                </a>
              ))}
            </div>
          </section>
        )}
        </div>
        </div>
        {!noData && r.dayTs.length > 7 && (
          <section className="card in" style={{ ["--i" as string]: 5, marginTop: 20, padding: 16 }}>
            <Scrubber r={r} end={end} onChange={scrub} playing={playing} onPlay={play} />
          </section>
        )}
        <Credit show={["data", "quotes"]} note="Balances, prices and holder data." />
        <Disclaimer />
        <Sheet open={ringOpen} onClose={() => setRingOpen(false)} title={RING_NAME[ringKind]}>
          <RingDetail r={r} ring={ringKind} end={end} />
        </Sheet>
      </main>
    </>
  );
}
