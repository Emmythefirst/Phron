import { Badge, Credit, Disclaimer, Gate, Spark, Token, Top } from "../components/ui";
import { exitFor, priced } from "../copy";
import { pct, usd } from "../format";
import type { Holding, Review } from "../types";

export default function Holdings() {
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

function View({ r }: { r: Review }) {
  const limit = r.rules.maxSingleTokenPct;
  const hs = [...priced(r)].sort((a, b) => b.paperUsd - a.paperUsd);

  let exitTotal = 0, noRoute = 0;
  for (const h of hs) {
    if (h.kind === "stable") { exitTotal += h.paperUsd; continue; }
    const e = exitFor(h, 1) ?? h.exits[h.exits.length - 1];
    if (e?.status === "ok") exitTotal += e.outUsdc;
    else if (e) noRoute++;
  }

  return (
    <>
      <Top />
      <main className="pad wide">
        <div className="cols cols-hold">
        <div className="col-l in" style={{ ["--i" as string]: 0 }}>
        <div className="lbl sub" style={{ fontWeight: 400 }}>Worth now</div>
        <div className={usd(r.now.totalUsd).length > 10 ? "big big-long" : "big"}>{usd(r.now.totalUsd)}</div>
        {hs.length > 0 && <div style={{ marginTop: 4, fontSize: 14, lineHeight: "20px", color: "var(--sub)" }}>
          {noRoute > 0
            ? <>Selling what has a route today would bring in about <b className="num" style={{ color: "var(--ink)", fontWeight: 500 }}>{usd(exitTotal)}</b>. {noRoute} {noRoute === 1 ? "holding has" : "holdings have"} no route, so {noRoute === 1 ? "it is" : "they are"} not counted.</>
            : <>Selling everything today would bring in about <b className="num" style={{ color: "var(--ink)", fontWeight: 500 }}>{usd(exitTotal)}</b>.</>}
        </div>}

        </div>
        <div className="col-r">
        {hs.length === 0 ? (
          <div className="note">No priced tokens in this wallet yet.</div>
        ) : (
          <div className="panel in" style={{ ["--i" as string]: 1 }}>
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
                      <div className="fill gr" style={{ width: `${(w / 100) * 150}px`, background: over ? "#111" : "#0070E0", animationDelay: "200ms" }} />
                      {limit != null && h.kind === "other" && <span className="tick" style={{ left: `${(limit / 100) * 150}px` }} />}
                    </div>
                  </div>
                  {h.spark && <Spark values={h.spark} />}
                  <div className="amt">
                    <div className="rt num">{usd(h.paperUsd)}</div>
                    <div className="rs num" style={ex.tone === "bad" ? { color: "#B42318", fontWeight: 500 } : undefined}>{ex.text}</div>
                  </div>
                </a>
              );
            })}
            {r.now.unpriced.map((u) => (
              <div key={u.token} className="row" style={{ minHeight: 64, padding: "12px 16px" }}>
                <Token symbol={u.symbol} src={u.imageUrl} />
                <div className="grow1"><div className="rt">{u.symbol ?? "Unknown token"}</div><div className="rs">No price found, so it is left out of every total.</div></div>
                <Badge tone="mute">Unpriced</Badge>
              </div>
            ))}
          </div>
        )}

        </div>
        </div>
        <p className="cap" style={{ margin: "16px 0 0" }}>
          {limit != null && hs.length > 0 ? `The tick marks your ${pct(limit, 0)} limit. SOL and stablecoins do not count toward it. ` : ""}
          Exit is what a Jupiter quote returns for the whole position today. A paper value with no exit is not money you can take out.
        </p>
        <Credit show={["data", "quotes"]} note="Prices and balances." />
        <Disclaimer />
      </main>
    </>
  );
}
