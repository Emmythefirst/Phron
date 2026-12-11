import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Credit, Disclaimer, Gate, Top } from "../components/ui";
import { RULE_LABEL, RULE_ORDER } from "../copy";
import { pct } from "../format";
import { useStore } from "../store";
import type { Review, Rules, RuleKey } from "../types";

export default function RulesScreen() {
  return <Gate>{(r) => <View r={r} />}</Gate>;
}

const DEFAULTS: Rules = { maxSingleTokenPct: 20, minUsdcPct: 5, minTokenAgeDays: 7, maxTop10Pct: 50, maxExitCostPct: 5 };
const same = (a: Rules, b: Rules) => RULE_ORDER.every((k) => a[k] === b[k]);

function View({ r }: { r: Review }) {
  const { address, isOwner, ensureSession, reload, say, previewPreset } = useStore();
  const [presets, setPresets] = useState<Record<string, Rules> | null>(null);
  const [rules, setRules] = useState<Rules>(r.rules);
  const [saved, setSaved] = useState<Rules>(r.rules);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = !same(rules, saved);

  useEffect(() => { api.presets().then(setPresets).catch(() => {}); }, []);
  useEffect(() => { setRules(r.rules); setSaved(r.rules); }, [r.rules]);

  const active = useMemo(() => (presets ? Object.keys(presets).find((k) => same(presets[k], rules)) ?? "custom" : r.rulesPreset), [presets, rules, r.rulesPreset]);

  const pickPreset = (name: string) => {
    if (!presets?.[name]) return;
    setRules(presets[name]);
    if (!isOwner) previewPreset(name); // look around without signing in
  };
  const set = (k: RuleKey, v: number | null) => setRules((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true); setErr(null);
    try {
      const s = await ensureSession();
      const preset = presets && Object.keys(presets).find((k) => same(presets[k], rules));
      await api.setRules(address!, s.token, preset ? { preset } : { params: rules });
      previewPreset(null);
      setSaved(rules);
      reload();
      say("Rules saved.");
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

        <div className="panel" style={{ marginTop: 16 }}>
          {RULE_ORDER.map((k) => {
            const meta = RULE_LABEL[k];
            const v = rules[k];
            const on = v != null;
            return (
              <div key={k} className="row" style={{ minHeight: 62 }}>
                <a className="grow1 rule-link" href={`#/rules/${k}`}><div className="rt">{meta.name}</div><div className="rs">{meta.help}. See its history</div></a>
                <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <input className="rowinput" type="number" inputMode="decimal" min={0} max={meta.unit === "%" ? 100 : 3650} value={on ? v : ""} disabled={!on} aria-label={`${meta.name} limit in ${meta.unit}`}
                    onChange={(e) => { const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n)) set(k, Math.max(0, Math.min(meta.unit === "%" ? 100 : 3650, n))); }} />
                  <span className="rs" style={{ width: 28 }}>{meta.unit}</span>
                </div>
                <button className={on ? "sw on" : "sw"} role="switch" aria-checked={on} aria-label={`${meta.name} on or off`} onClick={() => set(k, on ? null : DEFAULTS[k])} />
              </div>
            );
          })}
        </div>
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
          {isOwner ? "Saved rules also drive your weekly email and alerts." : "Saving asks your wallet to sign a message. It costs nothing and cannot move funds."}
        </p>
        </div>
        </div>
        <Credit show={["data"]} />
        <Disclaimer />
      </main>
    </>
  );
}
