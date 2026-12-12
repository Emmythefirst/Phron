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
  if (h.kind === "stable") return { text: `Exit ${usd(h.paperUsd)}` };
  if (h.kind === "sol") return { text: "Native SOL" };
  const e = exitFor(h, 1) ?? h.exits[h.exits.length - 1];
  if (!e) return { text: "Exit not checked" };
  if (e.status === "no_route") return { text: "No sell route", tone: "bad" };
  if (e.status === "error") return { text: "Exit unavailable" };
  return { text: `Exit ${usd(e.outUsdc)}` };
}

/** Remembered on this device. Hidden is the default: a wallet of airdrop dust should open on what matters. */
const HIDE_KEY = "phron.hideSmall";
const readHide = () => { try { return localStorage.getItem(HIDE_KEY) !== "0"; } catch { return true; } };

const change = (p: number) => `${p >= 0 ? "+" : MINUS}${Math.abs(p).toFixed(1)}%`;

function View({ r }: { r: Review }) {
  const limit = r.rules.maxSingleTokenPct;
  const all = [...priced(r)].sort((a, b) => b.paperUsd - a.paperUsd);
  const [hide, setHide] = useState(readHide);
  const small = all.filter((h) => isSmall(h, limit));
  const hs = hide ? all.filter((h) => !isSmall(h, limit)) : all;
  const smallUsd = small.reduce((s, h) => s + h.paperUsd, 0);
  const flip = () => setHide((v) => { try { localStorage.setItem(HIDE_KEY, v ? "0" : "1"); } catch { /* private mode */ } return !v; });
  const today = todayMove(r);

  const ex = exitSummary(r);

  return (
    <>
      <Top />
      <main className="pad wide">
        <h1 className="sr">Portfolio</h1>
        <div className="in" style={{ ["--i" as string]: 0, marginTop: 16 }}><ValueChart r={r} exit={ex.exit} today={today} /></div>
        <div className="cols cols-hold">
        <div className="col-l bring in" style={{ ["--i" as string]: 1 }}>
          <div className="lbl">What it would really bring in</div>
          <div className="sv num" style={{ marginTop: 6 }}>{usd(ex.exit)}</div>
          <p className="cap" style={{ margin: "6px 0 0" }}>
            of {usd(ex.paper)} on paper.
            {ex.noRoute > 0 ? ` ${ex.noRoute} ${ex.noRoute === 1 ? "holding has" : "holdings have"} no sell route, so ${ex.noRoute === 1 ? "it counts" : "they count"} as zero.` : ""}
            {ex.unchecked > 0 ? ` ${ex.unchecked} small ${ex.unchecked === 1 ? "position was" : "positions were"} not quoted and counted at paper value.` : ""}
          </p>
        </div>
        <div className="col-r">
        {all.length === 0 ? (
          <div className="note">No priced tokens in this wallet yet.</div>
        ) : (<>
          {small.length > 0 && (
            <div className="listhead in" style={{ ["--i" as string]: 2 }}>
              <span className="cap">{hide ? `${hs.length} of ${all.length} tokens` : `${all.length} tokens`}</span>
              <label className="hidesmall">
                <span className="rs">Hide balances under {usd(1)}</span>
                <button type="button" role="switch" aria-checked={hide} className={hide ? "sw on" : "sw"} onClick={flip} aria-label={`Hide balances under ${usd(1)}`} />
              </label>
            </div>
          )}
          <div className="panel in" style={{ ["--i" as string]: 2 }}>
            {hs.map((h) => {
              const over = limit != null && h.kind === "other" && h.sharePct > limit;
              const top10 = r.rules.maxTop10Pct != null && h.indicators?.top10Pct != null && h.indicators.top10Pct > r.rules.maxTop10Pct;
              const stale = (h.priceStaleDays ?? 0) > STALE_DAYS;
              const ex = exitLine(h);
              const w = Math.max(1, Math.min(100, h.sharePct));
              return (
                <a key={h.token} className="row" href={`#/token/${h.token}`} style={{ minHeight: 76, padding: "12px 16px" }}>
                  <Token symbol={h.symbol} kind={h.kind} src={h.imageUrl} />
                  <div className="grow1">
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className="rt">{h.symbol ?? "Unknown"}</span>
                      {over && <Badge tone="bad">Over limit</Badge>}
                      {top10 && <Badge tone="warn">Top-10 {pct(h.indicators!.top10Pct, 0)}</Badge>}
                      {stale && <Badge tone="warn">Price {h.priceStaleDays}d old</Badge>}
                    </div>
                    <div className="rs num">{pct(h.sharePct)} of wallet</div>
                    <div className="track" style={{ width: 150, marginTop: 8 }}>
                      <div className="fill gr" style={{ width: `${(w / 100) * 150}px`, background: over ? "var(--kept)" : "var(--blue)", animationDelay: "200ms" }} />
                      {limit != null && h.kind === "other" && <span className="tick" style={{ left: `${(limit / 100) * 150}px` }} />}
                    </div>
                  </div>
                  {h.spark && <Spark values={h.spark} />}
                  <div className="chg num" title="Since yesterday's close, 00:00 UTC" style={{ color: h.changePct == null ? "var(--sub)" : h.changePct >= 0 ? "var(--ok-ink)" : "var(--bad-ink)" }}>{h.changePct == null ? "" : change(h.changePct)}</div>
                  <div className="amt">
                    <div className="rt num">{usd(h.paperUsd)}</div>
                    <div className="rs num" style={ex.tone === "bad" ? { color: "var(--bad-ink)", fontWeight: 600 } : undefined}>{ex.text}</div>
                  </div>
                </a>
              );
            })}
            {hide && small.length > 0 && (
              <button type="button" className="row rowbtn" style={{ minHeight: 52 }} onClick={flip}>
                <div className="grow1 rs">{small.length} small {small.length === 1 ? "balance is" : "balances are"} hidden, {usd(smallUsd)} together</div>
                <span className="rt" style={{ color: "var(--blue)" }}>Show</span>
              </button>
            )}
            {r.now.unpriced.map((u) => (
              <div key={u.token} className="row" style={{ minHeight: 64, padding: "12px 16px" }}>
                <Token symbol={u.symbol} src={u.imageUrl} />
                <div className="grow1"><div className="rt">{u.symbol ?? "Unknown token"}</div><div className="rs">No price found, so it is left out of every total.</div></div>
                <Badge tone="mute">Unpriced</Badge>
              </div>
            ))}
          </div>
        </>)}

        </div>
        </div>
        <p className="cap" style={{ margin: "16px 0 0" }}>
          {limit != null && hs.length > 0 ? `The tick marks your ${pct(limit, 0)} limit. SOL and stablecoins do not count toward it. ` : ""}
          The green and red figures are the move since yesterday's close (00:00 UTC), shown where the token traded. Exit is what a Jupiter quote returns for the whole position today. A paper value with no exit is not money you can take out.
        </p>
        <Credit show={["data", "quotes"]} note="Prices and balances." />
        <Disclaimer />
      </main>
    </>
  );
}
