import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { dateLabel } from "../format";
import { useStore } from "../store";
import { approveSwap as approveTransaction } from "../wallet";
import type { Commit } from "../types";

/**
 * Write a fingerprint of the saved rules to Solana, signed by the person's own wallet. Only the hash is written.
 * Shown to the signed-in owner; anyone else sees one line about what it is.
 */
export function CommitCard({ unsaved, version }: { unsaved: boolean; version: string }) {
  const { address, isOwner, ensureSession, say } = useStore();
  const [commit, setCommit] = useState<Commit | null>(null);
  const [step, setStep] = useState<"" | "wallet" | "confirming">("");
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const refresh = useCallback(() => {
    if (address) api.commit(address).then((r) => setCommit(r.commit)).catch(() => {});
  }, [address]);
  // `version` changes when the saved rules do, so "your rules changed since" stays true
  useEffect(() => { refresh(); }, [refresh, version]);

  const record = async (signature: string, token: string) => {
    setStep("confirming");
    const r = await api.recordCommit(address!, token, signature);
    if (r.commit) { setCommit(r.commit); setSent(null); say("Your rulebook is on Solana."); }
    else setErr("Sent, but Solana has not confirmed it yet. Check again in a moment.");
  };
  const run = async () => {
    setErr(null);
    try {
      const s = await ensureSession();
      if (sent) { await record(sent, s.token); return; }
      setStep("wallet");
      const built = await api.buildCommit(address!, s.token);
      const signature = await approveTransaction(built.transaction);
      setSent(signature); // kept so a slow confirmation never asks for a second payment
      await record(signature, s.token);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setStep("");
    }
  };

  if (!isOwner) return <p className="cap" style={{ margin: "16px 0 0" }}>Once your rules are saved you can also write their fingerprint to Solana, as proof of what you committed to.</p>;

  return (
    <section className="card" style={{ marginTop: 16, padding: "14px 16px" }} aria-live="polite">
      <div className="rt">On-chain record</div>
      {commit ? (
        <p className="rs" style={{ margin: "2px 0 0" }}>
          Committed {dateLabel(commit.committedAt)}. {commit.current ? "These rules match it." : "Your rules changed since."}{" "}
          <a style={{ color: "var(--blue)" }} href={`https://solscan.io/tx/${commit.signature}`} target="_blank" rel="noopener noreferrer">View transaction</a>
        </p>
      ) : (
        <p className="rs" style={{ margin: "2px 0 0" }}>Write a fingerprint of these rules to Solana, signed by your wallet. It proves what you committed to and when. Your limits are not written, only their hash.</p>
      )}
      {(!commit?.current || sent) && (
        <>
          <button className="btn btn-secondary" style={{ marginTop: 10 }} disabled={step !== "" || unsaved} onClick={run}>
            {step === "wallet" ? <><span className="spin" />Approve in your wallet</> : step === "confirming" ? <><span className="spin" />Confirming on Solana</> : sent ? "Check again" : commit ? "Commit again" : "Commit to Solana"}
          </button>
          <p className="cap" style={{ margin: "6px 0 0" }}>{unsaved ? "Save your rules first." : "Costs a network fee of about 0.000005 SOL."}</p>
        </>
      )}
      {err && <p className="err-text" role="alert">{err}</p>}
    </section>
  );
}
