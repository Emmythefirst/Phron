import { useEffect, useState } from "react";
import { api } from "../api";
import { Badge, Credit, Disclaimer, Icon, Logo, Top } from "../components/ui";
import { useStore } from "../store";
import { ago, usd } from "../format";
import { Gate } from "../components/ui";
import type { Review } from "../types";

export default function EmailScreen() {
  return <Gate>{(r) => <View r={r} />}</Gate>;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

function View({ r }: { r: Review }) {
  const { address, isOwner, session, ensureSession, say, leave, signOutSession } = useStore();
  const [email, setEmail] = useState("");
  const [saved, setSaved] = useState<string | null>(null);
  const [weekly, setWeekly] = useState(true);
  const [alerts, setAlerts] = useState(true);
  const [busy, setBusy] = useState<"" | "save" | "test" | "delete">("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner || !session || !address) return;
    api.emailSettings(address, session.token)
      .then((s) => { setSaved(s.email); setEmail(s.email ?? ""); setWeekly(s.weekly); setAlerts(s.alerts); })
      .catch(() => {});
  }, [isOwner, session, address]);

  const run = async (kind: "save" | "test" | "delete", fn: (token: string) => Promise<void>) => {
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
    say(res.status === "sent" ? `Sample email sent to ${saved}.` : res.status === "dry_run" ? "Email is in test mode: stored, not sent." : "The email could not be sent. Try again.");
  });
  const del = () => run("delete", async (t) => {
    if (!window.confirm("Delete everything Phron stores about this wallet, including your email and saved rules?")) return;
    await api.deleteMe(address!, t);
    signOutSession(); say("Your data was deleted."); leave();
  });

  const bad = r.today.filter((c) => c.status === "breach").length;

  return (
    <>
      <Top back={{ to: "/rules", label: "Rules" }} />
      <main className="pad" style={{ paddingTop: 4 }}>
        <h1 className="h1">Email and alerts. <span className="dim">One review a week. One alert a day at most.</span></h1>

        <div className="panel" style={{ marginTop: 16 }}>
          <div className="row" style={{ minHeight: 62 }}>
            <span style={{ flex: "none", display: "flex", color: "var(--ink)" }}>{Icon.mail()}</span>
            <div className="grow1"><div className="rt">Weekly review</div><div className="rs">Mondays, a short summary of last week</div></div>
            <button className={weekly ? "sw on" : "sw"} role="switch" aria-checked={weekly} aria-label="Weekly review" onClick={() => { setWeekly(!weekly); if (saved) save(!weekly, alerts); }} />
          </div>
          <div className="row" style={{ minHeight: 62 }}>
            <span style={{ flex: "none", display: "flex", color: "var(--ink)" }}>{Icon.bell()}</span>
            <div className="grow1"><div className="rt">Rule-break alerts</div><div className="rs">At most one a day</div></div>
            <button className={alerts ? "sw on" : "sw"} role="switch" aria-checked={alerts} aria-label="Rule-break alerts" onClick={() => { setAlerts(!alerts); if (saved) save(weekly, !alerts); }} />
          </div>
        </div>

        <label className="lbl" htmlFor="em" style={{ display: "block", margin: "20px 0 8px" }}>Your email</label>
        <div className={err ? "field-wrap err" : "field-wrap"}>
          <input id="em" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} style={{ fontFamily: "Inter, system-ui, sans-serif", fontSize: 15 }} />
          {saved && saved === email.trim() && <Badge tone="ok">Saved</Badge>}
        </div>
        {err && <p className="err-text" role="alert">{err}</p>}
        <button className="btn btn-primary" style={{ marginTop: 12 }} disabled={busy !== "" || !email.trim()} onClick={() => save()}>
          {busy === "save" ? <><span className="spin" />Waiting for your wallet</> : isOwner ? "Save email" : "Sign in and save email"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0" }}>Phron only stores your email to send these messages. Delete it any time below.</p>

        <div className="cap" style={{ margin: "24px 0 8px" }}>What the weekly email looks like</div>
        <section className="card" style={{ padding: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "var(--ink)" }}><Logo size={18} />Phron</div>
          <div className="h2" style={{ marginTop: 12, fontSize: 20, lineHeight: "24px" }}>{r.rings.kept} of {r.rings.total - Object.values(r.rings.rings).reduce((n, x) => n + x.unknownDays, 0)} rule-days kept <span className="dim">this week.</span></div>
          <p style={{ margin: "8px 0 0", fontSize: 14, lineHeight: "20px", color: "var(--ink2)" }}>
            Your wallet is worth {usd(r.now.totalUsd)}. {bad > 0 ? `${bad} ${bad === 1 ? "check is" : "checks are"} over your limits today.` : "Everything is within your limits today."}
          </p>
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)", fontSize: 13, fontWeight: 500, color: "var(--blue)" }}>Open the full review</div>
        </section>
        <button className="btn btn-secondary" style={{ marginTop: 16 }} disabled={busy !== "" || !saved} onClick={test}>
          {busy === "test" ? <><span className="spin" />Sending</> : saved ? `Send a sample email to ${saved}` : "Save an email to send a sample"}
        </button>
        <p className="cap" style={{ margin: "8px 0 0" }}>Generated {ago(r.generatedAt)}.</p>

        {isOwner && <button className="btn btn-ghost" style={{ marginTop: 24, color: "#B42318" }} disabled={busy !== ""} onClick={del}>Delete everything Phron stores about me</button>}
        <Credit show={["data"]} />
        <Disclaimer />
      </main>
    </>
  );
}
