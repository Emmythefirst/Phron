import { useState } from "react";
import { Badge, Credit, Disclaimer, Gate, Top } from "../components/ui";
import { RULE_LABEL, RULE_ORDER, eventText } from "../copy";
import { dateLabel, weekday } from "../format";
import type { DayStatus, Review, RuleKey } from "../types";

export default function Timeline() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

function View({ r }: { r: Review }) {
  const [rule, setRule] = useState<RuleKey>("maxSingleTokenPct");
  const events = [...r.events].sort((a, b) => b.ts - a.ts).slice(0, 14);
  const h = r.ruleHistories.find((x) => x.rule === rule);
  const last56: DayStatus[] = h ? h.days.slice(-56) : [];
  while (last56.length < 56) last56.unshift("unknown");
  const cols = Array.from({ length: 8 }, (_, c) => last56.slice(c * 7, c * 7 + 7));
  const latest = cols[7];
  const keptLatest = latest.filter((d) => d === "ok").length;
  const knownLatest = latest.filter((d) => d !== "unknown").length;
  const available = RULE_ORDER.filter((k) => r.rules[k] != null);

  return (
    <>
      <Top />
      <main className="pad wide">
        <h1 className="h1 in">Timeline. <span className="dim">Every event that touched a rule.</span></h1>

        <div className="cols cols-tl">
        <div className="col-l-ev in" style={{ ["--i" as string]: 1 }}>
          {events.length === 0 && <div className="note">No events yet. Rule changes and trades show up here as Phron sees them.</div>}
          {events.map((e, i) => {
            const t = eventText(r, e);
            return (
              <div key={i} className="seq" style={{ paddingBottom: 16 }}>
                <span className={t.bad ? "pt bad" : "pt"} />
                <div className="grow1">
                  <div className="rs num">{weekday(e.ts)}, {dateLabel(e.ts)}</div>
                  <div className="rt" style={{ marginTop: 1 }}>{t.title}</div>
                  <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 8px", marginTop: 2 }}>
                    {t.sub && <span className="rs">{t.sub}</span>}
                    {t.badge && <Badge tone={t.badge.tone}>{t.badge.text}</Badge>}
                    {e.evidenceTx[0] && <a className="rs" style={{ color: "var(--blue)" }} href={`https://solscan.io/tx/${e.evidenceTx[0]}`} target="_blank" rel="noopener noreferrer">Transaction</a>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <section className="card in tlcard" style={{ ["--i" as string]: 2, padding: 20 }}>
          <h2 className="sec">{RULE_LABEL[rule].name}, last 8 weeks</h2>
          <div className="seg" role="group" aria-label="Rule" style={{ marginTop: 10, overflowX: "auto" }}>
            {available.map((k) => (
              <button key={k} className={k === rule ? "on" : ""} aria-pressed={k === rule} onClick={() => setRule(k)} style={{ flex: "none", padding: "0 10px", whiteSpace: "nowrap" }}>
                {{ maxSingleTokenPct: "Single token", minUsdcPct: "USDC floor", minTokenAgeDays: "Token age", maxTop10Pct: "Top-10", maxExitCostPct: "Exit cost" }[k]}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: 14 }}>
            <div style={{ display: "flex", gap: 6 }} role="img" aria-label={`Eight weeks of days for ${RULE_LABEL[rule].name}, oldest first. The latest week kept ${keptLatest} of ${knownLatest || 7} days.`}>
              {cols.map((col, c) => (
                <div key={c} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {col.map((s, i) => <span key={i} className={`cell ${s === "ok" ? "c-k" : s === "breach" ? "c-b" : "c-u"}`} />)}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mark" style={{ background: "#111" }} />Kept</span>
              <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mark" style={{ background: "#FFD3CE" }} />Broken</span>
              <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mark cell c-u" />No data</span>
            </div>
          </div>
          <p className="cap" style={{ margin: "10px 0 0" }}>
            {rule === "maxTop10Pct" || rule === "maxExitCostPct"
              ? "Holder and exit data are only known for days Phron has saved a check, so earlier days stay empty."
              : "Oldest week on the left, most recent on the right. Each column is one week, top to bottom."}
          </p>
        </section>
        </div>
        <Credit show={["data"]} note="Prices, balances and trade history." />
        <Disclaimer />
      </main>
    </>
  );
}
