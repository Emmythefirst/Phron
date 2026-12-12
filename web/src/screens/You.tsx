import { useState } from "react";
import { api } from "../api";
import { Avatar, Credit, Disclaimer, Top } from "../components/ui";
import { short } from "../format";
import { go } from "../router";
import { useStore } from "../store";
import { useTheme, type ThemePref } from "../hooks";

export default function You() {
  const { address, isOwner, wallets, nicks, setNick, open, forget, signOutSession, clearDevice, review, say, startTour, ensureSession, leave } = useStore();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [deleting, setDeleting] = useState(false);
  if (!address) { go("/connect"); return null; }
  const name = nicks[address] ?? short(address);

  const copy = async () => {
    try { await navigator.clipboard.writeText(address); say("Address copied."); } catch { say("Could not copy. Select the address and copy it."); }
  };
  const download = () => {
    if (!review) { say("Open your review first, then download it."); return; }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), note: "Everything Phron computed for this public address.", review }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `phron-${address.slice(0, 4)}-${address.slice(-4)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const save = () => { setNick(address, draft); setEditing(false); };
  // Ask first, then sign in with the wallet (so only its owner can do this), then delete. Nobody is left signed in if they back out.
  const deleteAll = async () => {
    if (!window.confirm("Delete everything Phron stores about this wallet: saved rules, daily checks, email and reports? This also removes the wallet from this device.")) return;
    setDeleting(true);
    try {
      const s = await ensureSession();
      await api.deleteMe(address, s.token);
      signOutSession(); say("Your data was deleted."); leave();
    } catch (e) { say((e as Error).message || "Could not delete. Try again."); }
    finally { setDeleting(false); }
  };

  return (
    <>
      <Top />
      <main className="pad wide">
        <h1 className="h1 in">You. <span className="dim">Your wallets<span className="phone-only">, alerts</span> and data.</span></h1>
        <div className="cols cols-you">
          <div className="col-l-you">
            <section className="card in" style={{ ["--i" as string]: 1, padding: 20 }}>
              <div className="prof">
                <Avatar address={address} label={nicks[address]} size={64} />
                <div className="grow1" style={{ minWidth: 0 }}>
                  {editing ? (
                    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="nickform">
                      <input className="rowinput sans" style={{ width: "100%", textAlign: "left", fontSize: 16 }} autoFocus value={draft} maxLength={24} placeholder="A name for this wallet" aria-label="Wallet name" onChange={(e) => setDraft(e.target.value)} />
                      <button className="btn btn-primary btn-sm auto" type="submit">Save</button>
                    </form>
                  ) : (
                    <div className="pname">{name}</div>
                  )}
                  <div className="mono sub" style={{ marginTop: 4, overflowWrap: "anywhere" }}>{address}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                    {isOwner ? <span className="badge b-ok">Signed in</span> : <span className="badge b-mute">Read only</span>}
                  </div>
                </div>
              </div>
              <div className="pactions">
                <button className="btn btn-secondary btn-sm auto" onClick={() => { setDraft(nicks[address] ?? ""); setEditing((e) => !e); }}>{editing ? "Cancel" : "Rename"}</button>
                <button className="btn btn-secondary btn-sm auto" onClick={copy}>Copy address</button>
              </div>
            </section>

            <section className="in" style={{ ["--i" as string]: 2 }}>
              <h2 className="sec" style={{ marginBottom: 8 }}>Wallets on this device</h2>
              <div className="panel">
                {wallets.map((w) => (
                  <div key={w} className="row" style={{ minHeight: 64 }}>
                    <Avatar address={w} label={nicks[w]} size={36} />
                    <button className="grow1 wbtn" onClick={() => w === address ? undefined : open(w)} aria-current={w === address ? "true" : undefined}>
                      <div className="rt">{nicks[w] ?? short(w)}</div>
                      <div className="rs mono">{short(w)}</div>
                    </button>
                    {w === address ? <span className="badge b-info">Viewing</span> : <button className="linkbtn rs" style={{ minHeight: 44, padding: "0 4px" }} onClick={() => forget(w)} aria-label={`Remove ${nicks[w] ?? short(w)} from this device`}>Remove</button>}
                  </div>
                ))}
                <a className="row" href="#/connect" style={{ minHeight: 56 }}><div className="grow1 rt" style={{ color: "var(--blue)" }}>Add another wallet</div></a>
              </div>
              <p className="cap" style={{ margin: "8px 0 0" }}>Wallets are kept on this device only. Phron stores a wallet on its server only after you sign in with it.</p>
            </section>
          </div>

          <div className="col-r-you">
            {/* the sidebar has the theme button and the email link; phones have no sidebar, so they stay here for them */}
            <section className="in phone-only" style={{ ["--i" as string]: 2 }}>
              <h2 className="sec" style={{ marginBottom: 8 }}>Appearance</h2>
              <div className="seg" role="group" aria-label="Theme">
                {([["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]] as [ThemePref, string][]).map(([id, label]) => (
                  <button key={id} className={theme.pref === id ? "on" : ""} aria-pressed={theme.pref === id} onClick={() => theme.set(id)}>{label}</button>
                ))}
              </div>
              <p className="cap" style={{ margin: "8px 0 0" }}>Auto follows your device. It applies everywhere, including the home page.</p>
            </section>

            <section className="in phone-only" style={{ ["--i" as string]: 2 }}>
              <h2 className="sec" style={{ marginBottom: 8 }}>Alerts</h2>
              <div className="panel">
                <a className="row" href="#/email" style={{ minHeight: 64 }}>
                  <div className="grow1"><div className="rt">Email and alerts</div><div className="rs">The weekly review, and rule-break alerts if you turn them on</div></div>
                  <span className="sub chev">›</span>
                </a>
              </div>
            </section>

            <section className="in" style={{ ["--i" as string]: 3 }}>
              <h2 className="sec" style={{ marginBottom: 8 }}>Your data</h2>
              <div className="panel">
                <button className="row rowbtn" onClick={download}><div className="grow1"><div className="rt">Download my data</div><div className="rs">Everything Phron computed for this address, as a JSON file</div></div></button>
                <button className="row rowbtn" disabled={deleting} onClick={deleteAll}><div className="grow1"><div className="rt">{deleting ? "Deleting…" : "Delete what Phron stores about me"}</div><div className="rs">Saved rules, daily checks, email and reports on Phron's server. Asks you to sign in with your wallet. If you never signed in, there is nothing to delete.</div></div></button>
                {isOwner && <button className="row rowbtn" onClick={() => { signOutSession(); say("Signed out of this wallet."); }}><div className="grow1"><div className="rt">Sign out</div><div className="rs">You can keep reading. Saving rules will ask you to sign in again.</div></div></button>}
                <button className="row rowbtn" onClick={() => { if (window.confirm("Remove every saved wallet, name and cached review from this device?")) clearDevice(); }}><div className="grow1"><div className="rt" style={{ color: "var(--bad-ink)" }}>Clear this device</div><div className="rs">Removes saved wallets, names and cached reviews here. Nothing on the server changes.</div></div></button>
              </div>
            </section>

            <section className="in" style={{ ["--i" as string]: 4 }}>
              <h2 className="sec" style={{ marginBottom: 8 }}>About</h2>
              <div className="panel">
                <a className="row" href="https://github.com/Emmythefirst/Phron#readme" target="_blank" rel="noopener noreferrer" style={{ minHeight: 56 }}><div className="grow1"><div className="rt">How Phron counts a rule-day</div><div className="rs">The method and the data sources, on GitHub</div></div></a>
                <button className="row rowbtn" onClick={() => { startTour(); go("/home"); }}><div className="grow1"><div className="rt">Replay the tour</div><div className="rs">A short walk through the four tabs</div></div></button>
              </div>
              <Credit show={["data", "quotes"]} note="Balances, prices and holder data." />
              <Disclaimer />
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
