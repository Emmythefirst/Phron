import { useEffect, useState } from "react";
import { api } from "../api";
import { Badge, Credit, Disclaimer, Gate, Top } from "../components/ui";
import { useStore } from "../store";

export default function EmailScreen() {
  return <Gate>{() => <View />}</Gate>;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

function View() {
  const { address, isOwner, session, ensureSession, say } = useStore();
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [weekly, setWeekly] = useState(true);
  const [alerts, setAlerts] = useState(false); // opt-in
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner || !session || !address) return;
    api.emailSettings(address, session.token)
      .then((s) => { setSaved(s.email); setEmail(s.email ?? ""); setWeekly(s.weekly); setAlerts(s.alerts); })
      .catch(() => {});
  }, [isOwner, session, address]);

  const run = async (fn: (token: string) => Promise<void>) => {
    setBusy(true); setErr(null);
    try { const s = await ensureSession(); await fn(s.token); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };

  const save = (nextWeekly = weekly, nextAlerts = alerts) => run(async (t) => {
    const v = email.trim();
    if (!EMAIL.test(v)) throw new Error("That email does not look right.");
    await api.setEmail(address!, t, v, nextWeekly, nextAlerts);
    setSaved(v); say("Email settings saved.");
  });
  return (
    <>
      <Top back={{ to: "/you", label: "You" }} />
      <main className="pad" style={{ paddingTop: 4 }}>
        <h1 className="h1">Email and alerts. <span className="dim">One review a week. Alerts only if you ask.</span></h1>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="row" style={{ minHeight: 62 }}>
            <div className="grow1"><div className="rt">Weekly review</div><div className="rs">Mondays, a short summary of last week</div></div>
            <button className={weekly ? "sw on" : "sw"} role="switch" aria-checked={weekly} aria-label="Weekly review" onClick={() => { setWeekly(!weekly); if (saved) save(!weekly, alerts); }} />
          </div>
          <div className="row" style={{ minHeight: 62 }}>
            <div className="grow1"><div className="rt">Rule-break alerts</div><div className="rs">Off unless you turn it on. At most one a day.</div></div>
            <button className={alerts ? "sw on" : "sw"} role="switch" aria-checked={alerts} aria-label="Rule-break alerts" onClick={() => { setAlerts(!alerts); if (saved) save(weekly, !alerts); }} />
          </div>
        </div>

        <label className="lbl" htmlFor="em" style={{ display: "block", margin: "20px 0 8px" }}>Your email</label>
        <div className={err ? "field-wrap err" : "field-wrap"}>
          <input id="em" type="email" inputMode="email" autoComplete="email" autoCapitalize="off" enterKeyHint="done" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="sans" />
          {saved && saved === email.trim() && <Badge tone="ok">Saved</Badge>}
        </div>
        {err && <p className="err-text" role="alert">{err}</p>}
        <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={busy || !email.trim()} onClick={() => save()}>
          {busy ? <><span className="spin" />Waiting for your wallet</> : isOwner ? "Save email" : "Sign in and save email"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0" }}>Phron only stores your email to send these messages. You can delete it, with everything else Phron stores, from the You tab. If an email doesn't show up, check your spam folder.</p>

        <Credit show={["data"]} />
        <Disclaimer />
      </main>
    </>
  );
}
