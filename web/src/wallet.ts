// Minimal browser-wallet bridge (Phantom, Solflare, Backpack and any wallet that injects a Solana provider).
// Phron never asks for more than: the public address, one signed sign-in message, and, only when you press the
// button, your approval of a swap transaction.
import { VersionedTransaction } from "@solana/web3.js";

interface Injected {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  publicKey?: { toString(): string } | null;
  connect(opts?: { onlyIfTrusted?: boolean }): Promise<{ publicKey: { toString(): string } } | void>;
  disconnect?(): Promise<void>;
  signMessage?(msg: Uint8Array, display?: string): Promise<{ signature: Uint8Array } | Uint8Array>;
  signAndSendTransaction?(tx: VersionedTransaction): Promise<{ signature: string } | string>;
}

declare global {
  interface Window {
    phantom?: { solana?: Injected };
    solflare?: Injected;
    backpack?: Injected;
    solana?: Injected;
  }
}

export function findProvider(): { name: string; p: Injected } | null {
  const w = window;
  if (w.phantom?.solana) return { name: "Phantom", p: w.phantom.solana };
  if (w.solflare) return { name: "Solflare", p: w.solflare };
  if (w.backpack) return { name: "Backpack", p: w.backpack };
  if (w.solana) return { name: "your wallet", p: w.solana };
  return null;
}

export class WalletError extends Error {}

function explain(e: unknown): WalletError {
  const m = String((e as any)?.message ?? e ?? "");
  const code = (e as any)?.code;
  if (code === 4001 || /reject|declin|cancel|denied/i.test(m)) return new WalletError("You declined the request in your wallet. Nothing was sent.");
  return new WalletError(m || "Your wallet did not respond.");
}

export async function connectWallet(): Promise<{ address: string; name: string }> {
  const found = findProvider();
  if (!found) throw new WalletError("No Solana wallet found in this browser. Install Phantom or Solflare, or paste an address to look around.");
  try {
    const res = await found.p.connect();
    const pk = (res && "publicKey" in res ? res.publicKey : found.p.publicKey) ?? null;
    if (!pk) throw new WalletError("Your wallet did not share an address.");
    return { address: pk.toString(), name: found.name };
  } catch (e) {
    throw e instanceof WalletError ? e : explain(e);
  }
}

export async function signText(message: string): Promise<string> {
  const found = findProvider();
  if (!found?.p.signMessage) throw new WalletError("This wallet cannot sign messages.");
  try {
    const out = await found.p.signMessage(new TextEncoder().encode(message), "utf8");
    const sig = out instanceof Uint8Array ? out : out.signature;
    let bin = "";
    sig.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin);
  } catch (e) {
    throw explain(e);
  }
}

/** Ask the wallet to sign and send an UNSIGNED base64 versioned transaction built by the server. */
export async function approveSwap(base64Tx: string): Promise<string> {
  const found = findProvider();
  if (!found?.p.signAndSendTransaction) throw new WalletError("This wallet cannot send transactions from here.");
  const raw = Uint8Array.from(atob(base64Tx), (c) => c.charCodeAt(0));
  const tx = VersionedTransaction.deserialize(raw);
  try {
    const out = await found.p.signAndSendTransaction(tx);
    return typeof out === "string" ? out : out.signature;
  } catch (e) {
    throw explain(e);
  }
}

export function activeAddress(): string | null {
  return findProvider()?.p.publicKey?.toString() ?? null;
}
