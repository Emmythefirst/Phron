import { useState } from "react";
import { Credit, Icon, Logo } from "../components/ui";
import { SOLANA_ADDRESS } from "../format";
import { useStore } from "../store";

export default function Connect() {
  const { open, connect, busy, sample } = useStore();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const v = value.trim();
    if (!SOLANA_ADDRESS.test(v)) { setError("That does not look like a Solana address. It is 32 to 44 letters and numbers."); return; }
    open(v);
  };
  const paste = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      setValue(t); setError(null);
    } catch { setError("Your browser blocked the clipboard. Paste with Ctrl+V instead."); }
  };
  const wallet = async () => {
    setError(null);
    try { await connect(); } catch (e) { setError((e as Error).message); }
  };

  const trust = [
    { icon: Icon.eye, t: "Read-only", s: "Phron reads public balances, trades and prices." },
    { icon: Icon.lock, t: "No signing to look around", s: "You approve a swap in your own wallet, or nothing moves." },
    { icon: Icon.shield, t: "Your rules, your call", s: "Phron does not tip trades or rate tokens as safe." },
  ];

  return (
    <>
      <div className="top"><div className="brand"><Logo />Phron</div></div>
      <main className="pad" style={{ paddingTop: 20 }}>
        <h1 className="h1 in" style={{ ["--i" as string]: 0, fontSize: 30, lineHeight: "34px" }}>
          Check your wallet against your own rules. <span className="dim">Every week, in plain words.</span>
        </h1>
        <form className="in" style={{ ["--i" as string]: 1, marginTop: 28 }} onSubmit={submit}>
          <label className="lbl" htmlFor="addr" style={{ display: "block", marginBottom: 8 }}>Solana wallet address</label>
          <div className={error ? "field-wrap err" : "field-wrap"}>
            <input id="addr" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }} placeholder="Paste an address" autoComplete="off" autoCapitalize="off" spellCheck={false} aria-invalid={!!error} aria-describedby="addr-help" />
            <button type="button" className="badge b-mute" style={{ border: 0, cursor: "pointer", height: 32, padding: "0 12px", fontSize: 13 }} onClick={paste}>Paste</button>
          </div>
          {error ? <p id="addr-help" className="err-text" role="alert">{error}</p> : <p id="addr-help" className="cap" style={{ margin: "8px 0 0" }}>Starts with a letter or number, 32 to 44 characters.</p>}
          <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={!value.trim()}>Check this wallet</button>
            <button type="button" className="btn btn-secondary" onClick={wallet} disabled={busy}>{busy ? <><span className="spin" />Waiting for your wallet</> : "Connect with a wallet app"}</button>
          </div>
        </form>
        <div className="panel in" style={{ ["--i" as string]: 3, marginTop: 24 }}>
          {trust.map((x) => (
            <div key={x.t} className="row" style={{ minHeight: 56, alignItems: "flex-start", padding: "12px 16px" }}>
              <span style={{ flex: "none", display: "flex", color: "var(--ink)" }}>{x.icon()}</span>
              <div className="grow1"><div className="rt">{x.t}</div><div className="rs">{x.s}</div></div>
            </div>
          ))}
        </div>
        <div className="in" style={{ ["--i" as string]: 4, marginTop: 16 }}>
          {sample && <button className="linkbtn rt" style={{ color: "var(--blue)", minHeight: 44 }} onClick={() => open(sample)}>Try a sample wallet</button>}
        </div>
        <p className="cap" style={{ margin: "4px 0 0" }}>Days before you connect stay grey until Phron has data for them.</p>
        <Credit show={["data"]} />
      </main>
    </>
  );
}
