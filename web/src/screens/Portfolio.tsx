import { useState } from "react";
import { Badge, Credit, Disclaimer, Gate, Spark, Token, Top } from "../components/ui";
import { ValueChart } from "../components/ValueChart";
import { exitSummary, isSmall, todayMove } from "../metrics";
import { exitFor, priced } from "../copy";
import { MINUS, pct, usd } from "../format";
import type { Holding, Review } from "../types";

export default function Portfolio() {
  return <Gate wide>{(r) => <View r={r} />}</Gate>;
}

const STALE_DAYS = 7;

function exitLine(h: Holding): { text: string; tone?: "bad" } {
  if (h.kind === "stable") return { text: usd(h.paperUsd) };
  if (h.kind === "sol") return { text: "Native SOL" };
  const e = exitFor(h, 1) ?? h.exits[h.exits.length - 1];
  if (!e) return { text: "Not checked" };
  if (e.status === "no_route") return { text: "No sell route", tone: "bad" };
  if (e.status === "error") return { text: "Unavailable" };
  return { text: usd(e.outUsdc) };
}

/** Remembered on this device. Hidden is the default: a wallet of airdrop dust should open on what matters. */
const HIDE_KEY = "phron.hideSmall";
const readHide = () => { try { return localStorage.getItem(HIDE_KEY) !== "0"; } catch { return true; } };

const change = (p: number) => `${p >= 0 ? "+" : MINUS}${Math.abs(p).toFixed(1)}%`;

type Filter = "all" | "over" | "noroute" | "dormant";

function View({ r }: { r: Review }) {
  const limit = r.rules.maxSingleTokenPct;
  const all = [...priced(r)].sort((a, b) => b.paperUsd - a.paperUsd);
  const [hide, setHide] = useState(readHide);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const isOver = (h: Holding) => limit != null && h.kind === "other" && h.sharePct > limit;
  const isStale = (h: Holding) => (h.priceStaleDays ?? 0) > STALE_DAYS;
  const noRoute = (h: Holding) => h.kind === "other" && exitLine(h).tone === "bad";
  const FILTERS: { id: Filter; label: string; test: (h: Holding) => boolean }[] = [
    { id: "all", label: "All", test: () => true },
    { id: "over", label: "Over your limit", test: isOver },
    { id: "noroute", label: "No sell route", test: noRoute },
    { id: "dormant", label: "Not traded lately", test: isStale },
  ];

  const test = FILTERS.find((f) => f.id === filter)!.test;
  const needle = q.trim().toLowerCase();
  const matching = all.filter((h) => test(h) && (!needle || `${h.symbol ?? ""} ${h.token}`.toLowerCase().includes(needle)));
  // hiding dust only applies to the plain list: when you search or filter, you asked to see what matches
  const plain = filter === "all" && !needle;
  const small = all.filter((h) => isSmall(h, limit));
  const rows = plain && hide ? matching.filter((h) => !isSmall(h, limit)) : matching;
  const smallUsd = small.reduce((s, h) => s + h.paperUsd, 0);
  const flip = () => setHide((v) => { try { localStorage.setItem(HIDE_KEY, v ? "0" : "1"); } catch { /* private mode */ } return !v; });

  const ex = exitSummary(r);
  const today = todayMove(r);
  const reset = () => { setFilter("all"); setQ(""); };

  return (
    <>
      <Top />
      <main className="pad wide port">
        <h1 className="h1">Portfolio <span className="dim">What you hold, and what it would sell for.</span></h1>

        <div className="port-top">
          <div className="in" style={{ ["--i" as string]: 0 }}><ValueChart r={r} exit={ex.exit} today={today} /></div>
          <aside className="bring card in" style={{ ["--i" as string]: 1 }}>
            <div className="lbl sub">If you sold it all today</div>
            <div className="sv num">{usd(ex.exit)}</div>
            <dl className="bring-list">
              <div><dt>On paper</dt><dd className="num">{usd(ex.paper)}</dd></div>
              <div><dt>With no sell route</dt><dd className="num">{ex.noRoute} {ex.noRoute === 1 ? "token" : "tokens"}</dd></div>
              <div><dt>Not quoted, at paper value</dt><dd className="num">{ex.unchecked} {ex.unchecked === 1 ? "token" : "tokens"}</dd></div>
            </dl>
          </aside>
        </div>

        {all.length === 0 ? (
          <div className="note" style={{ marginTop: 20 }}>No priced tokens in this wallet yet.</div>
        ) : (
          <section className="in" style={{ ["--i" as string]: 2 }}>
            <div className="toolbar">
              <div className="chips" role="group" aria-label="Filter tokens">
                {FILTERS.map((f) => {
                  const n = all.filter(f.test).length;
                  return (
                    <button key={f.id} type="button" className={filter === f.id ? "chip on" : "chip"} aria-pressed={filter === f.id} disabled={n === 0 && f.id !== "all"} onClick={() => setFilter(f.id)}>
                      {f.label} <span className="num">{n}</span>
                    </button>
                  );
                })}
              </div>
              <input className="search" type="search" placeholder="Search tokens" aria-label="Search tokens" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>

            <div className="panel table">
              <div className="thead" aria-hidden="true">
                <span>Token</span><span>Share of wallet</span><span>14 days</span><span className="r">Today</span><span className="r">Value</span><span className="r">If sold</span>
              </div>
              {rows.map((h) => {
                const over = isOver(h);
                const top10 = r.rules.maxTop10Pct != null && h.indicators?.top10Pct != null && h.indicators.top10Pct > r.rules.maxTop10Pct;
                const out = exitLine(h);
                const w = Math.max(1, Math.min(100, h.sharePct));
                return (
                  <a key={h.token} className="trow" href={`#/token/${h.token}`}>
                    <div className="t-name">
                      <Token symbol={h.symbol} kind={h.kind} src={h.imageUrl} size={28} />
                      <div className="grow1">
                        <span className="rt">{h.symbol ?? "Unknown"}</span>
                        {(over || top10 || isStale(h)) && (
                          <span className="t-tags">
                            {over && <Badge tone="bad">Over limit</Badge>}
                            {top10 && <Badge tone="warn">Top-10 {pct(h.indicators!.top10Pct, 0)}</Badge>}
                            {isStale(h) && <Badge tone="mute">{h.priceStaleDays}d old price</Badge>}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="t-share">
                      <span className="rs num">{pct(h.sharePct)}</span>
                      <div className="track">
                        <div className="fill" style={{ width: `${w}%`, background: over ? "var(--breach-ring, var(--breach))" : "var(--kept)" }} />
                        {limit != null && h.kind === "other" && <span className="tick" style={{ left: `${limit}%` }} />}
                      </div>
                    </div>
                    <div className="t-spark">{h.spark ? <Spark values={h.spark} /> : <span className="rs">–</span>}</div>
                    <div className="t-chg num r" style={{ color: h.changePct == null ? "var(--sub)" : h.changePct >= 0 ? "var(--ok-ink)" : "var(--bad-ink)" }}>{h.changePct == null ? "–" : change(h.changePct)}</div>
                    <div className="t-val num r rt">{usd(h.paperUsd)}</div>
                    <div className="t-exit num r rs" style={out.tone === "bad" ? { color: "var(--bad-ink)" } : undefined}>{out.text}</div>
                  </a>
                );
              })}
              {plain && hide && small.length > 0 && (
                <button type="button" className="tfoot" onClick={flip}>
                  <span>{small.length} small {small.length === 1 ? "balance" : "balances"} under {usd(1)} hidden, {usd(smallUsd)} together</span><b>Show</b>
                </button>
              )}
              {plain && !hide && small.length > 0 && (
                <button type="button" className="tfoot" onClick={flip}><span>Showing everything</span><b>Hide balances under {usd(1)}</b></button>
              )}
              {plain && r.now.unpriced.map((u) => (
                <div key={u.token} className="trow unpriced">
                  <div className="t-name"><Token symbol={u.symbol} src={u.imageUrl} size={28} /><div className="grow1"><span className="rt">{u.symbol ?? "Unknown token"}</span></div></div>
                  <div className="rs">No price found, so it is left out of every total.</div>
                </div>
              ))}
              {rows.length === 0 && (
                <div className="tempty">No tokens match. <button type="button" className="linkbtn" onClick={reset}>Clear filters</button></div>
              )}
            </div>
          </section>
        )}

        <p className="cap" style={{ margin: "12px 0 0" }}>
          {limit != null && all.length > 0 ? `The tick marks your ${pct(limit, 0)} limit. SOL and stablecoins do not count toward it. ` : ""}
          “Today” is the move since yesterday's close (00:00 UTC). “If sold” is a Jupiter quote for the whole position.
        </p>
        <Credit show={["data", "quotes"]} note="Prices and balances." />
        <Disclaimer />
      </main>
    </>
  );
}
