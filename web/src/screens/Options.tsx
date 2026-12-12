import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Badge, Credit, Disclaimer, Gate, Skeleton, Top } from "../components/ui";
import { RULE_LABEL, holdingOf } from "../copy";
import { pct, usd } from "../format";
import { useStore } from "../store";
import type { Holding, Review, Scenario, SwapPreview } from "../types";
import { activeAddress, approveSwap, connectWallet } from "../wallet";

export default function Options({ mint }: { mint: string }) {
  return <Gate>{(r) => <View r={r} mint={mint} />}</Gate>;
}

interface Opt { id: string; name: string; fraction: number; sub: string }

function buildOptions(r: Review, h: Holding): Opt[] {
  const limit = r.rules.maxSingleTokenPct;
  const out: Opt[] = [];
  if (limit != null && h.kind === "other" && h.sharePct > limit) {
    // Fraction of the position that brings its share of the wallet back to the limit (sold value stays in the wallet as USDC).
    // Aim a little under the limit (5% buffer) so swap costs and rounding still leave the share within it.
    const f = Math.min(1, Math.max(0.01, Math.ceil(((h.sharePct - limit * 0.95) / h.sharePct) * 100) / 100));
    out.push({ id: "trim", name: "Trim to your limit", fraction: f, sub: `Sell ${Math.round(f * 100)}% of it` });
  }
  out.push({ id: "half", name: "Sell half", fraction: 0.5, sub: "Sell 50% of it" });
  out.push({ id: "all", name: "Sell all of it", fraction: 1, sub: "Sell 100% of it" });
  return out;
}

function View({ r, mint }: { r: Review; mint: string }) {
  const { address, say } = useStore();
  const h = holdingOf(r, mint);
  const opts = useMemo(() => (h ? buildOptions(r, h) : []), [r, h]);
  const [pick, setPick] = useState(0);
  const [sc, setSc] = useState<Record<string, Scenario | "loading">>({});
  const [preview, setPreview] = useState<SwapPreview | "loading" | { error: string } | null>(null);
  const [sig, setSig] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!h || !address) return;
    let live = true;
    const init: Record<string, "loading"> = {};
    opts.forEach((o) => (init[o.id] = "loading"));
    setSc(init);
    opts.forEach((o) => {
      api.scenario(address, h.token, o.fraction)
        .then((s) => live && setSc((p) => ({ ...p, [o.id]: s })))
        .catch((e) => live && setSc((p) => ({ ...p, [o.id]: { status: "unavailable", message: e.message } })));
    });
    return () => { live = false; };
  }, [address, h?.token, opts.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setPreview(null); setSig(null); }, [pick]);

  if (!h) {
    return (<><Top back={{ to: "/home", label: "Overview" }} /><main className="pad"><h1 className="h1">Not in this wallet. <span className="dim">That token is not among the holdings Phron can price.</span></h1></main></>);
  }

  const symbol = h.symbol ?? "this token";
  const cur = opts[pick];
  const s = sc[cur.id];
  const allNoRoute = Object.values(sc).length > 0 && Object.values(sc).every((x) => x !== "loading" && x.status === "no_route");
  const limit = r.rules.maxSingleTokenPct;
  const over = limit != null && h.sharePct > limit;
  const owner = activeAddress() === address;

  const doPreview = async () => {
    if (!address) return;
    setPreview("loading");
    try { setPreview(await api.swap(address, h.token, cur.fraction)); }
    catch (e) { setPreview({ error: (e as Error).message }); }
  };
  const doApprove = async (p: SwapPreview) => {
    setSending(true);
    try {
      if (activeAddress() !== address) {
        const w = await connectWallet();
        if (w.address !== address) throw new Error("Your wallet is connected to a different address. Switch accounts in your wallet first.");
      }
      setSig(await approveSwap(p.swapTransaction));
      say("Swap sent from your wallet.");
    } catch (e) { say((e as Error).message); }
    finally { setSending(false); }
  };

  return (
    <>
      <Top back={{ to: "/home", label: "Overview" }} />
      <main className="pad wide" style={{ paddingTop: 4 }}>
        <h1 className="h1">
          {allNoRoute ? <>No route to sell {symbol} was found. <span className="dim">So there is nothing to preview.</span></>
            : over ? <>{symbol} is {Math.round(h.sharePct - (limit ?? 0))} points over your limit. <span className="dim">What each option costs.</span></>
            : <>What selling {symbol} would cost. <span className="dim">{symbol} is within your limits today.</span></>}
        </h1>

        {allNoRoute ? (
          <div className="noroute" style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="note warn">
              Jupiter found no route for {symbol} at any size. Its {usd(h.paperUsd)} is a paper value
              {(h.priceStaleDays ?? 0) > 7 ? <> from a price that is {h.priceStaleDays} days old</> : null}, not money you can take out right now.
            </div>
            <div className="note">Your options are to hold it, or to change a rule so it matches what you actually can do.</div>
            <a className="btn btn-secondary" href="#/rules">Review your rules</a>
            <a className="btn btn-ghost" href="#/home">Leave it as it is</a>
          </div>
        ) : (
          <div className="cols cols-opt">
            <div className="col-l-opt" style={{ display: "flex", flexDirection: "column", gap: 8 }} role="group" aria-label="Choose an option">
              {opts.map((o, i) => {
                const x = sc[o.id];
                const cost = x && x !== "loading" && x.status === "ok" ? `${pct(x.exitCostPct)} · ${usd(x.paperUsd - x.receiveUsdc)}` : x === "loading" ? "…" : "n/a";
                return (
                  <button key={o.id} className={i === pick ? "opt on" : "opt"} aria-pressed={i === pick} onClick={() => setPick(i)}>
                    <span className="rad" />
                    <span className="grow1">
                      <span className="rt" style={{ display: "block" }}>{o.name}</span>
                      <span className="rs num" style={{ display: "block" }}>
                        {x && x !== "loading" && x.status === "ok" ? `Sell ${usd(x.paperUsd)} of ${symbol}` : o.sub}
                      </span>
                    </span>
                    <span className="num rt">{cost}</span>
                  </button>
                );
              })}
            </div>

            <div className="col-r-opt">
            <section className="card" style={{ padding: 16 }} aria-live="polite">
              {s === "loading" || !s ? (
                <><Skeleton h={16} w="60%" /><Skeleton h={6} mt={14} /><Skeleton h={100} mt={16} /></>
              ) : s.status !== "ok" ? (
                <div className="rt" style={{ fontWeight: 400 }}>{s.status === "no_route" ? `No route was found to sell this much ${symbol}.` : (s.message ?? "A live quote is not available right now. Try again in a minute.")}</div>
              ) : (
                <ScenarioCard r={r} h={h} s={s} />
              )}
            </section>
            <p className="cap" style={{ margin: "8px 0 0" }}>Estimate from a Jupiter quote at this size. Your wallet shows the final quote before you approve.</p>

            {sig ? (
              <div className="note" style={{ marginTop: 16, flexDirection: "column", gap: 4 }} role="status">
                <b>Sent.</b>
                <span>Your wallet submitted the swap. Rule checks update on the next refresh.</span>
                <a className="linkbtn" style={{ fontWeight: 500 }} href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noopener noreferrer">View on Solscan</a>
              </div>
            ) : preview && preview !== "loading" && "swapTransaction" in preview ? (
              <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                <div className={preview.simulation.ok ? "note" : "note warn"} role="status">
                  {preview.simulation.ok
                    ? <><Badge tone="ok">Simulation passed</Badge><span>Phron built this swap and simulated it without sending. It is unsigned. Nothing moves until you approve it in your wallet.</span></>
                    : <><Badge tone="warn">Simulation failed</Badge><span>{preview.simulation.error ?? "The simulation did not succeed."} Do not approve this one.</span></>}
                </div>
                <button className="btn btn-primary" disabled={!preview.simulation.ok || sending} onClick={() => doApprove(preview)}>
                  {sending ? <><span className="spin" />Waiting for your wallet</> : owner ? "Approve in your wallet" : "Connect wallet to approve"}
                </button>
              </div>
            ) : (
              <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
                {preview && preview !== "loading" && "error" in preview && <p className="err-text" role="alert" style={{ margin: 0 }}>{preview.error}</p>}
                <button className="btn btn-primary" onClick={doPreview} disabled={preview === "loading" || !s || s === "loading" || s.status !== "ok"}>
                  {preview === "loading" ? <><span className="spin" />Building and simulating</> : "Preview swap in your wallet"}
                </button>
                <a className="btn btn-secondary" href="#/home">Leave it as it is</a>
                <p className="cap" style={{ margin: 0, textAlign: "center" }}>
                  {over ? "Leaving it keeps today's allocation check broken. Nothing else changes." : "Leaving it changes nothing."}
                </p>
              </div>
            )}
            </div>
          </div>
        )}
        <Credit show={["quotes", "data"]} note="Quotes and price impact." />
        <Disclaimer />
      </main>
    </>
  );
}

function ScenarioCard({ r, h, s }: { r: Review; h: Holding; s: Extract<Scenario, { status: "ok" }> }) {
  const limit = r.rules.maxSingleTokenPct;
  const usdcAfter = s.ruleChanges.find((c) => c.rule === "minUsdcPct")?.valueAfter;
  const changed = s.ruleChanges.filter((c) => c.before !== c.after);
  const w = (v: number) => Math.max(0, Math.min(100, v));
  return (
    <>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <span className="lbl">{h.symbol ?? "Token"} share of wallet</span>
        <span className="num rt">{pct(s.shareBeforePct, 0)} to {pct(s.shareAfterPct, 0)}</span>
      </div>
      <div className="track" style={{ marginTop: 10, height: 6 }}>
        <div className="fill" style={{ height: 6, width: "100%", background: "#D4D4D8", transform: `scaleX(${w(s.shareBeforePct) / 100})` }} />
        <div className="fill" style={{ height: 6, width: "100%", background: "var(--blue)", transform: `scaleX(${w(s.shareAfterPct) / 100})`, transition: "transform 300ms var(--ease)" }} />
        {limit != null && <span className="tick" style={{ left: `${limit}%`, top: -4, height: 14 }} />}
      </div>
      <div className="cap" style={{ marginTop: 6 }}>{limit != null ? `Your limit is ${pct(limit, 0)}, marked by the tick.` : "No single-token limit is set."}</div>
      <div style={{ marginTop: 12, borderTop: "1px solid var(--line)" }}>
        <div className="kv"><span className="grow1 rs" style={{ fontSize: 13 }}>You sell</span><span className="num rt">{usd(s.paperUsd)} of {h.symbol}</span></div>
        <div className="kv"><span className="grow1 rs" style={{ fontSize: 13 }}>You receive, about</span><span className="num rt">{usd(s.receiveUsdc)} in USDC</span></div>
        <div className="kv"><span className="grow1 rs" style={{ fontSize: 13 }}>Exit cost</span><span className="num rt">{pct(s.exitCostPct)} {"·"} {s.paperUsd - s.receiveUsdc > 0 ? usd(s.paperUsd - s.receiveUsdc) : "$0"}</span></div>
        <div className="kv"><span className="grow1 rs" style={{ fontSize: 13 }}>Price impact</span><span className="num rt">{pct(s.priceImpactPct)}</span></div>
        {usdcAfter != null && <div className="kv"><span className="grow1 rs" style={{ fontSize: 13 }}>USDC afterwards</span><span className="num rt">{pct(usdcAfter, 0)} of wallet</span></div>}
      </div>
      {changed.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="lbl">Against your rules</div>
          {changed.map((c, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="grow1 rs" style={{ fontSize: 13 }}>{RULE_LABEL[c.rule].name}</span>
              <Badge tone={c.after === "ok" ? "ok" : "bad"}>{c.before === "breach" ? "Broken" : "Kept"} {"→"} {c.after === "ok" ? "Kept" : "Broken"}</Badge>
            </div>
          ))}
        </div>
      )}
      {changed.length === 0 && <p className="cap" style={{ margin: "10px 0 0" }}>No rule changes status at this size.</p>}
    </>
  );
}
