import { useEffect, useRef, useState } from "react";
import { useOrbit } from "../landingMotion";
import { Badge, Chevron, Credit, Disclaimer, Gate, Legend, Rings, Top, lastSevenTs, ringDays } from "../components/ui";
import { causeShort, openBreak } from "../breaks";
import { headroom } from "../headroom";
import { focusToken, groupLooks, nameList, needsALook, staleSummary } from "../copy";
import { RING_COLOR, RING_NAME, ago, dateLabel, usd, weekday } from "../format";
import { activeRings, dayLabelTs, streaks, weekCompare } from "../metrics";
import { DayRules, NoteGroup, RingDetail } from "../components/HomeParts";
import { Scrubber } from "../components/Scrubber";
import { DayDots, Hero, Tiles } from "../components/Overview";
import { Sheet } from "../components/Sheet";
import { Movers } from "../components/WeekMoney";
import { SMALL_MOVE } from "../money";
import type { Review, Ring, RuleKey } from "../types";


export default function Home() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

function View({ r }: { r: Review }) {
  const latest = r.dayTs.length - 1;
  // a day the person tapped, shown in a sheet; the sheet keeps its content while it slides away
  const [day, setDay] = useState(latest);
  const [dayOpen, setDayOpen] = useState(false);
  const pick = (i: number) => { setPlaying(false); setDay(i); setDayOpen(true); };
  // the seven days the rules half is looking at: the slider at the bottom moves it, the money above stays on this week
  const [end, setEnd] = useState(latest);
  const [playing, setPlaying] = useState(false);
  const isNow = end === latest;
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setEnd((e) => Math.min(latest, e + 1)), 150);
    return () => window.clearInterval(t);
  }, [playing, latest]);
  useEffect(() => { if (playing && end >= latest) setPlaying(false); }, [playing, end, latest]);
  const scrub = (i: number) => { setPlaying(false); setEnd(i); };
  const play = () => { if (!playing && end >= latest) setEnd(Math.min(6, latest)); setPlaying((p) => !p); };
  const [hot, setHot] = useState<Ring | null>(null);
  const orbit = useRef<HTMLDivElement>(null);
  useOrbit(orbit, 30);
  const [ringKind, setRingKind] = useState<Ring>("allocation");
  const [ringOpen, setRingOpen] = useState(false);
  const rings = activeRings(r);
  const days = ringDays(r, end);
  const ts = lastSevenTs(r, end);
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
  const cmp = weekCompare(r, end);
  const diff = cmp.prev ? cmp.kept - cmp.prev.kept : null;
  const run = streaks(r, end);
  const runNow = streaks(r, latest);
  const week = r.weeks[r.weeks.length - 1];
  const broken = new Set(r.today.filter((c) => c.status === "breach").map((c) => c.rule)).size;
  // a week with no swaps and nothing moving has no movers to list
  const moved = !!week && (week.swaps > 0 || Math.abs(week.result.performanceUsd) >= SMALL_MOVE);
  const dayName = (i: number) => (i === latest ? "Today" : `${weekday(dayLabelTs(r, i))}, ${dateLabel(dayLabelTs(r, i))}`);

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
          <div className="bento">
            {week && <div className="s7 stack"><Hero week={week} broken={broken} /></div>}

            <section className="bc weekcard s5 in" style={{ ["--i" as string]: 1 }}>
              <div className="bc-head">
                <h2 className="sec">{isNow ? "Your rules this week" : `7 days to ${weekday(ts[ts.length - 1])}, ${dateLabel(ts[ts.length - 1])}`}</h2>
                {!isNow && <button type="button" className="linkbtn rt" style={{ minHeight: 24 }} onClick={() => scrub(latest)}>Back to today</button>}
              </div>
              <p className="weekbig">{known === 0 ? "No rule was checked." : <><b className="num">{kept}</b>of {known} rule-days kept</>}</p>
              <DayDots r={r} end={end} onPick={pick} />
              <p className="bc-note">
                {diff == null ? "" : diff > 0 ? <><span className="up">Up {diff}</span> on the week before. </> : diff < 0 ? <><span className="down">Down {-diff}</span> on the week before. </> : "Same as the week before. "}
                {run.current > 0 ? `${run.current} clean ${run.current === 1 ? "day" : "days"} in a row.` : run.best > 0 ? `Best clean run so far: ${run.best} ${run.best === 1 ? "day" : "days"}.` : slipped > 0 ? "No clean day yet." : ""}
                {unknown > 0 && slipped === 0 ? ` ${unknown} have no data yet.` : ""}
              </p>
            </section>

            {week && <div className="s12"><Tiles r={r} week={week} streak={runNow.current} best={runNow.best} /></div>}

            {week && moved && <div className="bc movers-card s12"><Movers r={r} week={week} latest /></div>}

            <section className="bc s7 in" style={{ ["--i" as string]: 7 }}>
              {!isNow && (
                <>
                  <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
                    <h2 className="sec">{dayName(end)}</h2>
                    <span className="cap">How each rule did that day</span>
                  </div>
                  <DayRules r={r} i={end} />
                  <p className="bc-note" style={{ marginTop: 12 }}>Earlier days are rebuilt from your trades and balances. Holder and exit data are only known for days Phron saved a check, so those days stay grey.</p>
                </>
              )}
              {isNow && <>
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

                {(stale.n > 0 || routeNotes.length > 0) && (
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
                {r.now.unpriced.length > 0 && (
                  <div className="note in" style={{ ["--i" as string]: 3, marginTop: 8 }}>
                    {r.now.unpriced.length} {r.now.unpriced.length === 1 ? "token has" : "tokens have"} no price ({nameList(r.now.unpriced.map((u) => u.symbol ?? "an unknown token"))}), so {r.now.unpriced.length === 1 ? "it is" : "they are"} left out of every total.
                  </div>
                )}

                {room.length > 0 && (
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
              </>}
            </section>

            <div className="s5">
              <section className="bc ringcard in" style={{ ["--i" as string]: 8 }}>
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
              {focus && isNow && <a className="btn btn-primary" style={{ marginTop: 14 }} href={`#/options/${focus.token}`}>See options for {focus.symbol ?? "this token"}</a>}
            </div>

            {r.dayTs.length > 7 && (
              <section className="bc s12 in" style={{ ["--i" as string]: 9 }}>
                <Scrubber r={r} end={end} onChange={scrub} playing={playing} onPlay={play} />
              </section>
            )}

          </div>
        )}
        <Credit show={["data", "quotes"]} note="Balances, prices and holder data." />
        <Disclaimer />
        <Sheet open={ringOpen} onClose={() => setRingOpen(false)} title={RING_NAME[ringKind]}>
          <RingDetail r={r} ring={ringKind} end={end} />
        </Sheet>
        <Sheet open={dayOpen} onClose={() => setDayOpen(false)} title={dayName(day)}>
          <p className="cap" style={{ margin: "0 0 12px" }}>How each rule did {day === latest ? "today" : "that day"}.</p>
          <DayRules r={r} i={day} />
          {day !== latest && <p className="cap" style={{ margin: "12px 0 0" }}>Earlier days are rebuilt from your trades and balances. Holder and exit data are only known for days Phron saved a check.</p>}
        </Sheet>
      </main>
    </>
  );
}
