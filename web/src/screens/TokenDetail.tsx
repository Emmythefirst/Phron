import { go } from "../router";
import { Badge, Credit, Disclaimer, Gate, Token, Top } from "../components/ui";
import { TokenChart } from "../components/TokenChart";
import { exitFor, holdingOf, stableFloor } from "../copy";
import { pct, usd } from "../format";
import { headroom } from "../headroom";
import type { Holding, Review } from "../types";

export default function TokenDetail({ mint }: { mint: string }) {
  return <Gate>{(r) => <View r={r} mint={mint} />}</Gate>;
}

type Check = { label: string; value: string; badge: { tone: "ok" | "bad" | "warn" | "mute"; text: string } };

function checks(r: Review, h: Holding): Check[] {
  const R = r.rules;
  const out: Check[] = [];
  if (h.kind === "other") {
    if (R.maxSingleTokenPct != null)
      out.push({ label: "Share of your wallet", value: pct(h.sharePct), badge: h.sharePct > R.maxSingleTokenPct ? { tone: "bad", text: `Over ${pct(R.maxSingleTokenPct, 0)}` } : { tone: "ok", text: `Under ${pct(R.maxSingleTokenPct, 0)}` } });
    if (R.maxExitCostPct != null) {
      const e = exitFor(h, 1);
      if (!e || e.status === "no_route") out.push({ label: "Exit cost, all of it", value: "No route", badge: { tone: "bad", text: "Cannot sell" } });
      else if (e.status === "ok") out.push({ label: "Exit cost, all of it", value: pct(e.costPct), badge: e.costPct > R.maxExitCostPct ? { tone: "bad", text: `Over ${pct(R.maxExitCostPct, 0)}` } : { tone: "ok", text: `Under ${pct(R.maxExitCostPct, 0)}` } });
      else out.push({ label: "Exit cost, all of it", value: "Not available", badge: { tone: "mute", text: "No data" } });
    }
    if (R.maxTop10Pct != null) {
      const t = h.indicators?.top10Pct;
      out.push({ label: "Top-10 holders own", value: t == null ? "Not available" : pct(t, 0), badge: t == null ? { tone: "mute", text: "No data" } : t > R.maxTop10Pct ? { tone: "bad", text: `Over ${pct(R.maxTop10Pct, 0)}` } : { tone: "ok", text: `Under ${pct(R.maxTop10Pct, 0)}` } });
    }
    if (R.minTokenAgeDays != null) {
      const a = h.facts.ageDays;
      out.push({ label: "Pool age", value: a == null ? "Not available" : a >= 730 ? "2+ years" : a >= 60 ? `${Math.round(a / 30)} months` : `${Math.max(0, Math.floor(a))} days`, badge: a == null ? { tone: "mute", text: "No data" } : a < R.minTokenAgeDays ? { tone: "bad", text: `Under ${R.minTokenAgeDays} days` } : { tone: "ok", text: `Past ${R.minTokenAgeDays} days` } });
    }
    const m = h.indicators;
    if (m) {
      const set = [m.mintAuthoritySet && "Mint", m.freezeAuthoritySet && "Freeze"].filter(Boolean) as string[];
      out.push({ label: "Mint and freeze authority", value: set.length ? `${set.join(" and ")} set` : "None", badge: set.length ? { tone: "warn", text: "Observed" } : { tone: "ok", text: "Clear" } });
    }
  } else if (h.kind === "stable") {
    const f = stableFloor(r);
    if (f) out.push({ label: f.together ? "All your stablecoins together" : "Share of your wallet", value: pct(f.share), badge: f.kept ? { tone: "ok", text: `Above ${pct(f.floor, 0)} floor` } : { tone: "bad", text: `Under ${pct(f.floor, 0)} floor` } });
  }
  if ((h.priceStaleDays ?? 0) > 7) out.push({ label: "Last trade seen", value: `${h.priceStaleDays} days ago`, badge: { tone: "warn", text: "Stale price" } });
  return out;
}

function View({ r, mint }: { r: Review; mint: string }) {
  const h = holdingOf(r, mint);
  if (!h) {
    return (
      <>
        <Top back={{ to: "/portfolio", label: "Portfolio" }} />
        <main className="pad"><h1 className="h1">Not in this wallet. <span className="dim">That token is not among the holdings Phron can price.</span></h1></main>
      </>
    );
  }
  const exits = h.exits;
  const full = exitFor(h, 1);
  const none = h.kind === "other" && exits.length > 0 && exits.every((e) => e.status === "no_route");
  const noExitData = h.kind === "other" && exits.length === 0;
  const limit = r.rules.maxExitCostPct;
  const maxCost = Math.max(limit ?? 5, ...exits.map((e) => (e.status === "ok" ? e.costPct : 0)), 1);
  const stale = (h.priceStaleDays ?? 0) > 7;

  return (
    <>
      <Top back={{ to: "/portfolio", label: "Portfolio" }} />
      <main className="pad" style={{ paddingTop: 4 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Token symbol={h.symbol} kind={h.kind} size={44} src={h.imageUrl} />
          <div><div className="h2">{h.symbol ?? "Unknown token"}</div><div className="rs num">{usd(h.paperUsd)}, {pct(h.sharePct)} of your wallet</div></div>
        </div>

        <TokenChart h={h} />

        {h.kind === "other" && (
          <>
            <h1 className="h1" style={{ marginTop: 24, fontSize: 24, lineHeight: "28px" }}>
              {none ? <>No route to sell it was found. <span className="dim">Paper value is not exit value.</span></>
                : full?.status === "ok" ? <>Selling all of it costs {pct(full.costPct)}. <span className="dim">{full.costPct > 0.5 ? "Smaller sells cost less." : "Small sells cost very little."}</span></>
                : <>Exit cost is not available right now. <span className="dim">Try again in a minute.</span></>}
            </h1>

            {stale && (
              <div className="note warn" style={{ marginTop: 12 }}>
                This token has not traded for {h.priceStaleDays} days. The {usd(h.paperUsd)} is the last known price, not a current one.
              </div>
            )}

            {!noExitData && (
              <div style={{ marginTop: 16 }} role="group" aria-label="Estimated cost by sell size">
                {exits.map((e) => {
                  const dollars = h.paperUsd * e.fraction;
                  const ok = e.status === "ok";
                  const w = ok ? Math.max(2, Math.min(100, (e.costPct / maxCost) * 88)) : 0;
                  const over = ok && limit != null && e.costPct > limit;
                  return (
                    <div key={e.fraction} style={{ display: "flex", alignItems: "center", gap: 12, height: 36 }}>
                      <span className="num rt" style={{ flex: "none", minWidth: 52, fontWeight: 400 }}>{usd(dollars)}</span>
                      <div className="track grow1"><div className="fill gr" style={{ width: `${w}%`, background: over ? "var(--kept)" : "var(--blue)", animationDelay: "150ms" }} /></div>
                      <span className="num rt" style={{ flex: "none", minWidth: 64, textAlign: "right", color: ok ? undefined : "var(--bad-ink)" }}>{ok ? pct(e.costPct) : e.status === "no_route" ? "No route" : "n/a"}</span>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="cap" style={{ margin: "6px 0 0" }}>
              Cost is the gap between a Jupiter quote at each size and the CoinGecko price. Network fees are extra.{limit != null ? ` Your limit is ${pct(limit, 0)}.` : ""}
            </p>
          </>
        )}
        {h.kind !== "other" && (
          <h1 className="h1" style={{ marginTop: 24, fontSize: 24, lineHeight: "28px" }}>
            {h.kind === "stable" ? <>A stablecoin. <span className="dim">Counts toward your stablecoin floor, not your single-token limit.</span></> : <>SOL. <span className="dim">Not counted toward your single-token limit.</span></>}
          </h1>
        )}

        <h2 className="sec" style={{ marginTop: 24, marginBottom: 8 }}>Checks for this token</h2>
        <div className="panel">
          {checks(r, h).map((c) => (
            <div key={c.label} className="row" style={{ minHeight: 44 }}>
              <span className="grow1 rt" style={{ fontWeight: 400, color: "var(--ink2)" }}>{c.label}</span>
              <span className="num rt" style={{ fontWeight: 500 }}>{c.value}</span>
              <Badge tone={c.badge.tone}>{c.badge.text}</Badge>
            </div>
          ))}
          {checks(r, h).length === 0 && <div className="row"><span className="rs">No rules apply to this holding.</span></div>}
        </div>
        <p className="cap" style={{ margin: "8px 0 0" }}>These are observed facts checked against your own limits, not a safety rating.</p>
        {headroom(r).filter((x) => x.token === mint && x.rule === "maxSingleTokenPct").map((x) => <p key={x.key} className="cap" style={{ margin: "4px 0 0", color: "var(--ink2)" }}>{x.detail}</p>)}

        {h.kind === "other" && (
          <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={() => go(`/options/${h.token}`)}>See options for {h.symbol ?? "this token"}</button>
        )}
        <Credit show={["data", "quotes"]} note="Token data and prices." />
        <Disclaimer />
      </main>
    </>
  );
}
