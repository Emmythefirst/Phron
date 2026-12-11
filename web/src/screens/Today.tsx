import { useState } from "react";
import { Badge, Chevron, CountUp, Credit, Disclaimer, Gate, Legend, Rings, Top, lastSevenTs, ringDays } from "../components/ui";
import { focusToken, nameList, needsALook } from "../copy";
import { RING_COLOR, RING_NAME, ago, usd } from "../format";
import type { Review, Ring } from "../types";

const RINGS: Ring[] = ["allocation", "exposure", "exitReady"];

export default function Today() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

function View({ r }: { r: Review }) {
  const [hot, setHot] = useState<Ring | null>(null);
  const days = ringDays(r);
  const ts = lastSevenTs(r);
  const looks = needsALook(r);
  const focus = focusToken(r);
  const known = RINGS.reduce((n, k) => n + days[k].filter((d) => d !== "unknown").length, 0);
  const kept = RINGS.reduce((n, k) => n + days[k].filter((d) => d === "ok").length, 0);
  const unknown = RINGS.reduce((n, k) => n + days[k].filter((d) => d === "unknown").length, 0);
  const slipped = known - kept;
  const notes = r.observations.filter((o) => o.kind === "stale_price" || o.kind === "no_route");
  const noData = r.now.holdings.length === 0 && r.now.unpriced.length === 0;

  return (
    <>
      <Top />
      <main className="pad wide">
        {noData ? (
          <>
            <h1 className="h1">Nothing to check yet. <span className="dim">This wallet holds no tokens.</span></h1>
            <p className="cap" style={{ marginTop: 12 }}>Add something to the wallet, or open a different address. Phron only reads public data.</p>
          </>
        ) : (
          <h1 className="h1 in" style={{ ["--i" as string]: 0 }}>
            <CountUp value={kept} /> of {known} rule-days kept.{" "}
            <span className="dim">
              {slipped > 0 ? <><span style={{ whiteSpace: "nowrap" }}><CountUp value={slipped} /> slipped</span> in the last 7 days.</> : unknown > 0 ? `${unknown} have no data yet.` : "Nothing slipped."}
            </span>
          </h1>
        )}

        <div className="cols">
        <div className="col-l">
        <section className="card in ringcard" style={{ ["--i" as string]: 1, padding: 20 }}>
          <div className="ringrow">
            <Rings days={days} labelTs={ts} size={168} hot={hot} />
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 14 }}>
              {RINGS.map((k) => {
                const kk = days[k].filter((d) => d === "ok").length;
                const kn = days[k].filter((d) => d !== "unknown").length;
                return (
                  <div key={k} className="legrow" style={{ display: "flex", gap: 10 }} onPointerEnter={() => setHot(k)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(k)} onBlur={() => setHot(null)} tabIndex={0}>
                    <span style={{ flex: "none", width: 8, height: 8, marginTop: 6, borderRadius: "50%", background: RING_COLOR[k] }} />
                    <div>
                      <div className="rt">{RING_NAME[k]}</div>
                      <div className="rs num">{kn === 0 ? "No data yet" : `${kk} of ${kn} ${kn === 1 ? "day" : "days"}`}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <Legend />
        </section>
        {focus && (
          <a className="btn btn-primary in" style={{ ["--i" as string]: 4, marginTop: 12 }} href={`#/options/${focus.token}`}>See options for {focus.symbol ?? "this token"}</a>
        )}
        {!noData && <a className="row in" style={{ ["--i" as string]: 5, marginTop: 8, padding: "0 4px", minHeight: 44, borderRadius: 10 }} href="#/digest">
          <span className="grow1 rs" style={{ fontSize: 13 }}>Worth now <b className="num" style={{ color: "var(--ink)", fontWeight: 500 }}>{usd(r.now.totalUsd)}</b></span>
          <span className="rt" style={{ fontSize: 13, color: "var(--blue)" }}>Read this week's review</span>
        </a>}
        </div>
        <div className="col-r">
        {!noData && <section className="in" style={{ ["--i" as string]: 2 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8 }}>
            <h2 className="sec">{looks.length ? "Needs a look" : "All within your rules"}</h2>
            <span className="cap">Updated {ago(r.generatedAt)}</span>
          </div>
          {looks.length > 0 ? (
            <div className="panel">
              {looks.map((l) => (
                <a key={l.key} className="row" href={`#${l.to}`} style={{ minHeight: 56 }}>
                  <div className="grow1"><div className="rt">{l.title}</div><div className="rs">{l.sub}</div></div>
                  <Badge tone={l.tone}>{RING_NAME[l.ring]}</Badge>
                  <Chevron />
                </a>
              ))}
            </div>
          ) : (
            <div className="note">Every rule you set is within its limit today.</div>
          )}
        </section>}

        {notes.length > 0 && (
          <section className="in" style={{ ["--i" as string]: 3, marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {notes.map((o) => <div key={o.kind + o.token} className="note warn">{o.text}</div>)}
          </section>
        )}
        {r.now.unpriced.length > 0 && (
          <div className="note in" style={{ ["--i" as string]: 3, marginTop: 8 }}>
            {r.now.unpriced.length} {r.now.unpriced.length === 1 ? "token has" : "tokens have"} no price ({nameList(r.now.unpriced.map((u) => u.symbol ?? "an unknown token"))}), so {r.now.unpriced.length === 1 ? "it is" : "they are"} left out of every total.
          </div>
        )}

        </div>
        </div>
        <Credit show={["data", "quotes"]} note="Balances, prices and holder data." />
        <Disclaimer />
      </main>
    </>
  );
}
