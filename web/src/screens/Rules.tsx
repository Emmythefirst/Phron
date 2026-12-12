import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Credit, Disclaimer, Gate, Top } from "../components/ui";
import { CORE_RULES, RULE_CAP, RULE_GROUPS, RULE_INT, RULE_LABEL, RULE_ORDER, isLooser, limitText, type RuleUnit } from "../copy";
import { dateLabel, pct } from "../format";
import { useStore } from "../store";
import { Sheet } from "../components/Sheet";
import { CommitCard } from "../components/CommitCard";
import { decodeRules, encodeRules } from "../ruleShare";
import { go } from "../router";
import type { Review, Rules, RuleKey } from "../types";

export default function RulesScreen({ shared }: { shared?: string }) {
  return <Gate>{(r) => <View r={r} shared={shared} />}</Gate>;
}

const DEFAULTS: Record<RuleKey, number> = {
  maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5,
  maxSwapsPerWeek: 5, maxTradeUsd: 250, maxBuyAfterRisePct: 50,
  maxTokenCount: 8, maxLongTailPct: 60, minSolReserve: 0.05, minLiquidityUsd: 50_000, maxAuthorityPct: 25,
};
/** Presets describe the five original rules only; every other rule keeps the setting you chose. */
const sameCore = (a: Rules, b: Rules) => CORE_RULES.every((k) => (a[k] ?? null) === (b[k] ?? null));
const same = (a: Rules, b: Rules) => RULE_ORDER.every((k) => (a[k] ?? null) === (b[k] ?? null));
const UNIT_LABEL: Record<RuleUnit, string> = { "%": "%", days: "days", swaps: "swaps", $: "USD", tokens: "tokens", SOL: "SOL" };

function View({ r, shared }: { r: Review; shared?: string }) {
  const { address, isOwner, ensureSession, reload, say, previewPreset } = useStore();
  const [presets, setPresets] = useState<Record<string, Rules> | null>(null);
  // the inputs show what you last saved: a looser set that starts tomorrow is shown, with a note about today
  const pending = r.ruleLock?.pending ?? null;
  const target = pending?.rules ?? r.rules;
  const [rules, setRules] = useState<Rules>(target);
  const [saved, setSaved] = useState<Rules>(target);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = !same(rules, saved);
  const [library, setLibrary] = useState(false);
  const incoming = shared ? decodeRules(shared) : null;
  const share = async () => {
    const url = window.location.origin + window.location.pathname + "#/rules?set=" + encodeRules(rules);
    try { await navigator.clipboard.writeText(url); say("Link copied. Anyone who opens it can try your rules."); } catch { say("Could not copy the link."); }
  };

  useEffect(() => { api.presets().then(setPresets).catch(() => {}); }, []);
  useEffect(() => { const t = r.ruleLock?.pending?.rules ?? r.rules; setRules(t); setSaved(t); }, [r.rules, r.ruleLock]);
  const tomorrowDate = (from: string) => dateLabel(Date.parse(`${from}T00:00:00Z`) / 1000);
  const waiting = pending ? RULE_ORDER.filter((k) => (pending.rules[k] ?? null) !== (r.rules[k] ?? null)) : [];
  // only a saved rulebook has something to protect, so only then does loosening wait
  const willWait = isOwner && !!r.ruleLock && dirty && RULE_ORDER.some((k) => isLooser(k, rules[k] ?? null, r.rules[k] ?? null));

  const active = useMemo(() => (presets ? Object.keys(presets).find((k) => sameCore(presets[k], rules)) ?? "custom" : r.rulesPreset), [presets, rules, r.rulesPreset]);

  const pickPreset = (name: string) => {
    if (!presets?.[name]) return;
    // a preset sets the five holding rules; the habit rules you chose stay as they are
    const extras = Object.fromEntries(RULE_ORDER.filter((k) => !CORE_RULES.includes(k)).map((k) => [k, rules[k] ?? null]));
    setRules({ ...presets[name], ...extras });
    if (!isOwner) previewPreset(name); // look around without signing in
  };
  const set = (k: RuleKey, v: number | null) => setRules((p) => ({ ...p, [k]: v }));
  const row = (k: RuleKey) => {
    const meta = RULE_LABEL[k];
    const v = rules[k] ?? null;
    const on = v != null;
    const max = RULE_CAP[k];
    return (
      <div key={k} className="row" style={{ minHeight: 62 }}>
        <a className="grow1 rule-link" href={`#/rules/${k}`}><div className="rt">{meta.name}</div><div className="rs">{meta.help}. See its history</div></a>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <input className="rowinput" style={{ width: Math.min(150, Math.max(72, 30 + String(v ?? "").length * 11)) }} type="number" inputMode="decimal" min={0} max={max} value={on ? v : ""} disabled={!on} aria-label={`${meta.name} limit in ${UNIT_LABEL[meta.unit]}`}
            onChange={(e) => { const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n)) set(k, Math.max(0, Math.min(max, RULE_INT[k] ? Math.round(n) : n))); }} />
          <span className="rs" style={{ width: 36 }}>{UNIT_LABEL[meta.unit]}</span>
        </div>
        <button className={on ? "sw on" : "sw"} role="switch" aria-checked={on} aria-label={`${meta.name} on or off`} onClick={() => set(k, on ? null : DEFAULTS[k])} />
      </div>
    );
  };

  const save = async () => {
    setSaving(true); setErr(null);
    try {
      const s = await ensureSession();
      const extrasOn = RULE_ORDER.some((k) => !CORE_RULES.includes(k) && rules[k] != null);
      const preset = !extrasOn && presets && Object.keys(presets).find((k) => sameCore(presets[k], rules));
      const res = await api.setRules(address!, s.token, preset ? { preset } : { params: rules });
      previewPreset(null);
      setSaved(rules);
      reload();
      say(res.pending ? "Saved. Looser limits start tomorrow." : "Rules saved.");
    } catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  };

  const sug = r.suggestions;
  const single = rules.maxSingleTokenPct;

  return (
    <>
      <Top />
      <main className="pad wide">
        <h1 className="h1">Your rules. <span className="dim">Pick a preset, then adjust.</span></h1>
        <div className="cols cols-rules">
        <div className="col-l-rules">
        <div className="seg" role="group" aria-label="Preset">
          {["careful", "balanced", "bold"].map((p) => (
            <button key={p} className={active === p ? "on" : ""} aria-pressed={active === p} onClick={() => pickPreset(p)} style={{ textTransform: "capitalize" }}>{p}</button>
          ))}
        </div>
        {active === "custom" && <p className="cap" style={{ margin: "8px 0 0" }}>Custom: you changed at least one limit.</p>}

        <div className="rulebar">
          <button className="btn btn-secondary btn-sm auto" onClick={() => setLibrary(true)} aria-haspopup="dialog">Add a rule</button>
          <button className="btn btn-ghost btn-sm auto" onClick={share}>Copy a link to my rules</button>
        </div>

        {shared && (
          <section className="card sharedbox" aria-live="polite">
            {incoming ? (
              <>
                <div className="rt">Someone shared these rules with you</div>
                <div className="sharedlist">
                  {RULE_ORDER.filter((k) => incoming[k] != null).map((k) => <div key={k} className="rs">{RULE_LABEL[k].name}: {limitText(k, incoming[k] as number).toLowerCase()}</div>)}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                  <button className="btn btn-primary btn-sm auto" onClick={() => { setRules(incoming); go("/rules"); say("Loaded. Save them to keep them."); }}>Use these rules</button>
                  <button className="btn btn-ghost btn-sm auto" onClick={() => go("/rules")}>Not now</button>
                </div>
                <p className="cap" style={{ margin: "10px 0 0" }}>Nothing changes until you save. A shared set is only numbers, never a wallet.</p>
              </>
            ) : (
              <>
                <div className="rt">That link is not a valid rule set.</div>
                <button className="btn btn-ghost btn-sm auto" style={{ marginTop: 8 }} onClick={() => go("/rules")}>Dismiss</button>
              </>
            )}
          </section>
        )}

        {pending && waiting.length > 0 && (
          <section className="card sharedbox" aria-live="polite">
            <div className="rt">Looser limits start tomorrow, {tomorrowDate(pending.from)}</div>
            <div className="sharedlist">
              {waiting.map((k) => <div key={k} className="rs">{RULE_LABEL[k].name}: {r.rules[k] == null ? "off" : limitText(k, r.rules[k] as number).toLowerCase()} today, {pending.rules[k] == null ? "off" : limitText(k, pending.rules[k] as number).toLowerCase()} from tomorrow</div>)}
            </div>
          </section>
        )}

        {RULE_GROUPS.map((g, gi) => (
          <section key={g.title}>
            <h2 className="sec" style={{ margin: gi === 0 ? "20px 0 8px" : "24px 0 4px" }}>{g.title}</h2>
            {g.note && <p className="cap" style={{ margin: "0 0 8px" }}>{g.note}</p>}
            <div className="panel">{g.rules.map(row)}</div>
          </section>
        ))}
        </div>
        <div className="col-r-rules">
        {sug && sug.candidates.length > 0 && single != null && (
          <section className="card" style={{ padding: "14px 16px" }}>
            <div className="rt">What a different single-token limit would have meant</div>
            <div className="rs" style={{ marginTop: 2, fontSize: 13, lineHeight: "18px" }}>Over the {sug.candidates[0].ofDays} days Phron looked at. This describes the past. It is not advice on where to set it.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
              {sug.candidates.map((c) => (
                <button key={c.limitPct} className={c.limitPct === single ? "btn btn-secondary btn-sm" : "btn btn-ghost btn-sm"} style={{ boxShadow: "inset 0 0 0 1px var(--line2)", height: 44, flexDirection: "column", gap: 0, justifyContent: "center", lineHeight: "16px" }} onClick={() => set("maxSingleTokenPct", c.limitPct)}>
                  <span className="num">{pct(c.limitPct, 0)}</span>
                  <span className="rs">{c.ofDays - c.breachDays} of {c.ofDays} kept</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {err && <p className="err-text" role="alert">{err}</p>}
        <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={save} disabled={saving || (!dirty && isOwner)}>
          {saving ? <><span className="spin" />Waiting for your wallet</> : isOwner ? (dirty ? "Save rules" : "Rules saved") : "Sign in to save rules"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0", textAlign: "center" }}>
          {isOwner ? (willWait ? "Tighter limits apply now. Looser ones start tomorrow (UTC)." : "Saved rules also drive your weekly email and alerts.") : "Saving asks your wallet to sign a message. It costs nothing and cannot move funds."}
        </p>
        <p className="cap" style={{ margin: "8px 0 0", textAlign: "center" }}>
          {r.ruleLock?.since ? `Dated since ${tomorrowDate(r.ruleLock.since)}. A past day keeps the limits it was judged by.` : "Once saved, loosening a limit waits until the next day, so it cannot turn a broken day green."}
        </p>
        <CommitCard unsaved={dirty} version={JSON.stringify(saved)} />
        </div>
        </div>
        <Credit show={["data"]} />
        <Disclaimer />
        <Sheet open={library} onClose={() => setLibrary(false)} title="Rule library">
          <p className="cap" style={{ margin: "0 0 12px" }}>Every rule Phron can count. {r.ruleLock ? "A rule you add counts from the day you save it." : "Add one and it starts counting from the history it already has."}</p>
          <div className="panel">
            {RULE_ORDER.map((k) => {
              const on = (rules[k] ?? null) != null;
              return (
                <button key={k} className="row rowbtn" style={{ minHeight: 72 }} onClick={() => { if (!on) set(k, DEFAULTS[k]); setLibrary(false); }}>
                  <div className="grow1">
                    <div className="rt">{RULE_LABEL[k].name}</div>
                    <div className="rs">{RULE_LABEL[k].help}</div>
                    <div className="rs">Starts at {limitText(k, DEFAULTS[k]).toLowerCase()}</div>
                  </div>
                  <span className={on ? "badge b-ok" : "badge b-info"}>{on ? "On" : "Add"}</span>
                </button>
              );
            })}
          </div>
        </Sheet>
      </main>
    </>
  );
}
