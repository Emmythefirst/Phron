import { useEffect, useState } from "react";
import { api } from "../api";
import { Badge, Credit, Disclaimer, Logo, Skeleton, Top } from "../components/ui";
import { useStore } from "../store";
import { ago } from "../format";
import { Gate } from "../components/ui";
import type { Review, WeeklySummary } from "../types";

export default function EmailScreen() {
  return <Gate>{(r) => <View r={r} />}</Gate>;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

function View({ r }: { r: Review }) {
  const { address, isOwner, session, ensureSession, say } = useStore();
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [weekly, setWeekly] = useState(true);
  const [alerts, setAlerts] = useState(false); // opt-in
  const [preview, setPreview] = useState<WeeklySummary | "loading" | null>("loading");
  const [busy, setBusy] = useState<"" | "save" | "test">("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner || !session || !address) return;
    api.emailSettings(address, session.token)
      .then((s) => { setSaved(s.email); setEmail(s.email ?? ""); setWeekly(s.weekly); setAlerts(s.alerts); })
      .catch(() => {});
  }, [isOwner, session, address]);

  // the preview is asked from the server, which writes the real email with the same function
  useEffect(() => {
    if (!address) return;
    let live = true;
    api.weeklyEmail(address).then((w) => live && setPreview(w)).catch(() => live && setPreview(null));
    return () => { live = false; };
  }, [address, r.generatedAt]);

  const run = async (kind: "save" | "test", fn: (token: string) => Promise<void>) => {
    setBusy(kind); setErr(null);
    try { const s = await ensureSession(); await fn(s.token); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(""); }
  };

  const save = (nextWeekly = weekly, nextAlerts = alerts) => run("save", async (t) => {
    const v = email.trim();
    if (!EMAIL.test(v)) throw new Error("That email does not look right.");
    await api.setEmail(address!, t, v, nextWeekly, nextAlerts);
    setSaved(v); say("Email settings saved.");
  });
  const test = () => run("test", async (t) => {
    if (!saved) throw new Error("Save your email first.");
    const res = await api.sendTestEmail(address!, t);
    say(res.status === "sent" ? `Sample email sent to ${saved}.` : res.status === "dry_run" ? "Email is in test mode: stored, not sent." : res.status === "limit" ? "Today's sample limit is reached. Try again tomorrow." : "The email could not be sent. Try again.");
  });
  return (
    <>
      <Top back={{ to: "/you", label: "You" }} />
      <main className="pad wide" style={{ paddingTop: 4 }}>
        <h1 className="h1">Email and alerts. <span className="dim">One review a week. Alerts only if you ask.</span></h1>

        <div className="cols cols-mail">
        <div className="col-l-mail">
        <div className="panel">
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
        <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={busy !== "" || !email.trim()} onClick={() => save()}>
          {busy === "save" ? <><span className="spin" />Waiting for your wallet</> : isOwner ? "Save email" : "Sign in and save email"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0" }}>Phron only stores your email to send these messages. You can delete it, with everything else Phron stores, from the You tab.</p>
        </div>
        <div className="col-r-mail">
        <div className="cap" style={{ margin: "0 0 8px" }}>What the weekly email looks like</div>
        <section className="card" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "var(--ink)" }}><Logo size={18} />Phron</div>
          {preview === "loading" ? (<><Skeleton h={20} w="80%" mt={14} /><Skeleton h={14} mt={12} /><Skeleton h={14} w="70%" mt={8} /></>) : preview == null ? (
            <p className="cap" style={{ margin: "12px 0 0" }}>The preview is not available right now.</p>
          ) : (
            <>
              <div className="h2" style={{ marginTop: 12, fontSize: 20, lineHeight: "24px" }}>{preview.headline}</div>
              <p style={{ margin: "6px 0 0", fontSize: 14, lineHeight: "20px", color: "var(--ink2)" }}>{preview.worth}</p>
              {preview.moved.length > 0 && (
                <>
                  <div className="rt" style={{ marginTop: 12 }}>What moved it</div>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: "20px", color: "var(--ink2)" }}>
                    {preview.moved.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                </>
              )}
              <p style={{ margin: "12px 0 0", fontSize: 14, lineHeight: "20px", color: "var(--ink2)" }}>{preview.rules}</p>
              {preview.started.length > 0 && (
                <>
                  <div className="rt" style={{ marginTop: 12 }}>What started this week</div>
                  <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: 14, lineHeight: "20px", color: "var(--ink2)" }}>
                    {preview.started.map((l, i) => <li key={i}>{l}</li>)}
                  </ul>
                  {preview.more > 0 && <p className="cap" style={{ margin: "4px 0 0" }}>And {preview.more} more.</p>}
                </>
              )}
            </>
          )}
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)", fontSize: 13, fontWeight: 500, color: "var(--blue)" }}>Open the full review</div>
        </section>
        <button className="btn btn-secondary" style={{ marginTop: 16 }} disabled={busy !== "" || !saved} onClick={test}>
          {busy === "test" ? <><span className="spin" />Sending</> : saved ? `Send a sample email to ${saved}` : "Save an email to send a sample"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0" }}>Generated {ago(r.generatedAt)}.</p>
        </div>
        </div>

        <Credit show={["data"]} />
        <Disclaimer />
      </main>
    </>
  );
}
