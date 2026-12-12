import { useState } from "react";
import { Badge, Credit, Disclaimer, Gate, Spark, Top } from "../components/ui";
import { DayRules } from "../components/HomeParts";
import { Heatmap } from "../components/Heatmap";
import { Sheet } from "../components/Sheet";
import { useMedia } from "../hooks";
import { useStore } from "../store";
import { shareWeek } from "../shareCard";
import { recurringBreak } from "../breaks";
import { RULE_LABEL, eventText } from "../copy";
import { dateLabel, pct, usd, weekday } from "../format";
import { anchorAndWeakest, dayLabelTs, reflection, ruleRates, weekdayPattern, weeklyTrend, weekEndIndex, windowTally } from "../metrics";
import type { Review, TimelineEvent } from "../types";

export default function Insights() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

const WD = ["M", "T", "W", "T", "F", "S", "S"];
const utcDay = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);

function groupByDay(events: TimelineEvent[]) {
  const groups: { key: string; ts: number; items: TimelineEvent[] }[] = [];
  for (const e of [...events].sort((a, b) => b.ts - a.ts)) {
    const key = utcDay(e.ts);
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.items.push(e); else groups.push({ key, ts: e.ts, items: [e] });
  }
  return groups;
}

function View({ r }: { r: Review }) {
  const [sel, setSel] = useState<number | null>(null);
  const wide = useMedia("(min-width: 900px)");
  const { say } = useStore();
  const [sharing, setSharing] = useState(false);
  const share = async () => {
    setSharing(true);
    try { const how = await shareWeek(r); if (how === "downloaded") say("Saved as an image. It shows your rule-days, never balances or your address."); }
    catch { say("Could not make the image. Try again."); }
    finally { setSharing(false); }
  };
  const dayTitle = (i: number) => (i === r.dayTs.length - 1 ? "Today" : `${weekday(dayLabelTs(r, i))}, ${dateLabel(dayLabelTs(r, i))}`);
  const [more, setMore] = useState(false);
  const [openDays, setOpenDays] = useState<Set<string>>(new Set());
  const toggleDay = (k: string) => setOpenDays((c) => { const n = new Set(c); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const refl = reflection(r);
  const trend = weeklyTrend(r, 8);
  const trendVals = trend.map((t) => t.pct).filter((x): x is number => x != null);
  const pat = weekdayPattern(r);
  const rates = ruleRates(r);
  const { anchor, weakest } = anchorAndWeakest(r);
  const repeat = recurringBreak(r);
  const groups = groupByDay(r.events);
  const shown = more ? groups : groups.slice(0, 4);
  const weeks = [...r.weeks].reverse();

  return (
    <>
      <Top />
      <main className="pad wide">
        <h1 className="h1 in">Insights. <span className="dim">What Phron noticed in your history.</span></h1>
        <div className="cols cols-ins">
          <div className="col-l-ins">
            <section className="card in insight" style={{ ["--i" as string]: 1 }}>
              <div className="ilabel">Weekly reflection</div>
              <h2 className="ititle">{refl.title}</h2>
              <p className="ibody">{refl.body}</p>
              <button className="btn btn-secondary btn-sm auto" style={{ marginTop: 14 }} onClick={share} disabled={sharing} aria-busy={sharing}>{sharing ? "Making the image" : "Share my week"}</button>
              <p className="cap" style={{ margin: "6px 0 0" }}>An image of your rule-days and rings. No balances, no address.</p>
              {trendVals.length >= 3 && (
                <div className="itrend">
                  <Spark values={trendVals} w={260} h={44} />
                  <div className="cap">Share of checked rule-days kept, week by week</div>
                </div>
              )}
            </section>

            <section className="card in insight" style={{ ["--i" as string]: 2 }}>
              <div className="ilabel">Pattern</div>
              {pat.best != null ? (
                <>
                  <h2 className="ititle">{pat.bestName}s are your strongest day.</h2>
                  <p className="ibody">You keep every rule most often on {pat.bestName}s, and least often on {pat.worstName}s.</p>
                </>
              ) : (
                <>
                  <h2 className="ititle">{pat.anyClean ? "No weekday stands out." : "No clean day yet."}</h2>
                  <p className="ibody">{pat.checkedDays === 0 ? "No day has been checked yet." : pat.anyClean ? "Your clean days are spread evenly across the week." : `Every one of the ${pat.checkedDays} checked days had at least one rule broken, so there is no pattern to find yet.`}</p>
                </>
              )}
              {pat.anyClean && <div className="wbars" role="img" aria-label={`Clean-day rate by weekday: ${pat.rates.map((x, i) => `${WD[i]} ${x == null ? "no data" : Math.round(x * 100) + "%"}`).join(", ")}`}>
                {pat.rates.map((x, i) => (
                  <div key={i} className="wb">
                    <div className="wb-track"><div className={`wb-fill${i === pat.best ? " best" : ""}`} style={{ height: `${x == null ? 3 : Math.max(3, x * 100)}%` }} /></div>
                    <span className="wb-l">{WD[i]}</span>
                  </div>
                ))}
              </div>}
            </section>

            {repeat && (
              <section className="card in insight" style={{ ["--i" as string]: 2 }}>
                <div className="ilabel">Repeat break</div>
                <h2 className="ititle">{RULE_LABEL[repeat.rule].name} keeps breaking.</h2>
                <p className="ibody">It broke on {repeat.times} separate days in this history{repeat.how ? `, ${repeat.how}` : ""}. <a style={{ color: "var(--blue)" }} href={`#/rules/${repeat.rule}`}>See each time</a></p>
              </section>
            )}

            {(anchor || weakest) && (
              <section className="card in insight" style={{ ["--i" as string]: 3 }}>
                <div className="ilabel">Your rules</div>
                {anchor && (
                  <a className="rrow" href={`#/rules/${anchor.rule}`}>
                    <div className="grow1"><div className="rt">{RULE_LABEL[anchor.rule].name} is your anchor</div><div className="rs">Kept on {anchor.kept} of {anchor.checked} checked days</div></div>
                    <span className="num rt">{pct(anchor.pct, 0)}</span>
                  </a>
                )}
                {weakest && (
                  <a className="rrow" href={`#/rules/${weakest.rule}`}>
                    <div className="grow1"><div className="rt">{RULE_LABEL[weakest.rule].name} needs the most attention</div><div className="rs">Kept on {weakest.kept} of {weakest.checked} checked days</div></div>
                    <span className="num rt">{pct(weakest.pct, 0)}</span>
                  </a>
                )}
                <div className="rbars">
                  {rates.map((x) => (
                    <a key={x.rule} className="rb" href={`#/rules/${x.rule}`}>
                      <span className="rs">{RULE_LABEL[x.rule].name}</span>
                      <div className="track"><div className="fill gr" style={{ width: `${x.pct ?? 0}%`, background: "var(--kept)" }} /></div>
                      <span className="num rs">{x.pct == null ? "Too early" : pct(x.pct, 0)}</span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>

          <div className="col-r-ins">
            <section className="card in insight" style={{ ["--i" as string]: 2 }}>
              <div className="ilabel">Every day</div>
              <Heatmap r={r} sel={sel} onPick={(i) => setSel((c) => (c === i ? null : i))} />
              {wide && sel != null && (
                <div style={{ marginTop: 16 }}>
                  <div className="rt" style={{ marginBottom: 8 }}>{dayTitle(sel)}</div>
                  <DayRules r={r} i={sel} />
                </div>
              )}
              {(sel == null || !wide) && <p className="cap" style={{ margin: "12px 0 0" }}>Tap a day to see how each rule did.</p>}
            </section>

            {weeks.length > 0 && (
              <section className="card in insight" style={{ ["--i" as string]: 3 }}>
                <div className="ilabel">Weekly reviews, with rule-days kept</div>
                <div>
                  {weeks.slice(0, 6).map((w, k) => {
                    const idx = r.weeks.length - 1 - k;
                    const net = w.result.performanceUsd;
                    const t = windowTally(r, weekEndIndex(r, idx));
                    return (
                      <a key={w.startTs} className="rrow" href={`#/digest?w=${idx}`}>
                        <div className="grow1">
                          <div className="rt">{dateLabel(w.startTs)} to {dateLabel(w.endTs - 1)}</div>
                          <div className="rs">{w.swaps} {w.swaps === 1 ? "swap" : "swaps"}, {w.flows} {w.flows === 1 ? "transfer" : "transfers"}, {usd(net, { sign: true })}</div>
                        </div>
                        <span className="num rt">{t.known > 0 ? `${t.kept} of ${t.known}` : "No data"}</span>
                      </a>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="card in insight" style={{ ["--i" as string]: 4 }}>
              <div className="ilabel">Activity</div>
              {groups.length === 0 && <p className="cap" style={{ margin: 0 }}>Nothing yet. Rule changes and trades show up here as Phron sees them.</p>}
              {shown.map((g) => (
                <div key={g.key} className="agroup">
                  <div className="aday">{weekday(g.ts)}, {dateLabel(g.ts)}<span className="sub"> · {g.items.length} {g.items.length === 1 ? "event" : "events"}</span></div>
                  {(openDays.has(g.key) ? g.items : g.items.slice(0, 5)).map((e, i) => {
                    const t = eventText(r, e);
                    return (
                      <div key={i} className="aitem">
                        <span className={t.bad ? "apt bad" : "apt"} />
                        <div className="grow1">
                          <div className="rt">{t.title}</div>
                          {(t.sub || e.evidenceTx[0]) && (
                            <div className="rs">{t.sub}{e.evidenceTx[0] && <> <a style={{ color: "var(--blue)" }} href={`https://solscan.io/tx/${e.evidenceTx[0]}`} target="_blank" rel="noopener noreferrer">Transaction</a></>}</div>
                          )}
                        </div>
                        {t.badge && <Badge tone={t.badge.tone}>{t.badge.text}</Badge>}
                      </div>
                    );
                  })}
                  {g.items.length > 5 && <button className="linkbtn rs" style={{ minHeight: 40, paddingLeft: 22 }} onClick={() => toggleDay(g.key)}>{openDays.has(g.key) ? "Show fewer" : `Show ${g.items.length - 5} more`}</button>}
                </div>
              ))}
              {groups.length > 4 && <button className="btn btn-ghost btn-sm auto" style={{ marginTop: 8 }} onClick={() => setMore((m) => !m)}>{more ? "Show less" : `Show ${groups.length - 4} more days`}</button>}
            </section>
          </div>
        </div>
        <Credit show={["data"]} note="Prices, balances and trade history." />
        <Disclaimer />
        {!wide && (
          <Sheet open={sel != null} onClose={() => setSel(null)} title={sel != null ? dayTitle(sel) : ""}>
            {sel != null && <DayRules r={r} i={sel} />}
          </Sheet>
        )}
      </main>
    </>
  );
}
