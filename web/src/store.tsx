import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";
import type { Review } from "./types";
import { activeAddress, connectWallet, signText } from "./wallet";
import { go } from "./router";
import { SOLANA_ADDRESS } from "./format";
import { resetOnboarding, tourDone } from "./onboarding";

/** `stale`: shown from the copy saved on this device while a fresh one loads. `error`: that refresh failed, the saved copy stays. */
type Load = { status: "idle" } | { status: "loading" } | { status: "ready"; data: Review; stale?: boolean; error?: string } | { status: "error"; message: string };
interface Session { token: string; address: string }

interface Ctx {
  address: string | null;
  isSample: boolean;
  sample: string | null;
  load: Load;
  review: Review | null;
  preset: string | null;
  session: Session | null;
  isOwner: boolean;
  busy: boolean;
  toast: string | null;
  say(msg: string): void;
  open(address: string): void;
  connect(): Promise<void>;
  leave(): void;
  reload(): void;
  previewPreset(p: string | null): void;
  ensureSession(): Promise<Session>;
  signOutSession(): void;
  wallets: string[];
  nicks: Record<string, string>;
  setNick(address: string, nick: string): void;
  forget(address: string): void;
  clearDevice(): void;
  /** the first-run tour: open for a first-time visitor, or on request from You */
  tourOpen: boolean;
  startTour(): void;
  endTour(): void;
}

const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("StoreProvider missing");
  return c;
};

const LS = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

/* The last review for each wallet is kept on this device so the app opens instantly and survives a slow or failed refresh. */
const cacheKey = (a: string, preset: string | null) => `phron.review.${a}.${preset ?? "saved"}`;
function readCache(a: string, preset: string | null): Review | null {
  if (import.meta.env.DEV && window.location.search.includes("data=")) return null; // dev stress data must never be cached
  try {
    const r = JSON.parse(LS.get(cacheKey(a, preset)) ?? "null");
    return r && r.address === a && typeof r.generatedAt === "string" && Array.isArray(r.dayTs) && r.now ? (r as Review) : null;
  } catch { return null; }
}
function writeCache(a: string, preset: string | null, r: Review) {
  if (import.meta.env.DEV && window.location.search.includes("data=")) return;
  LS.set(cacheKey(a, preset), JSON.stringify(r));
}
function clearCaches() {
  try { Object.keys(localStorage).filter((k) => k.startsWith("phron.review.")).forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ }
}

function readWallets(): string[] {
  try { const l = JSON.parse(LS.get("phron.wallets") ?? "[]"); return Array.isArray(l) ? l.filter((x) => typeof x === "string" && SOLANA_ADDRESS.test(x)).slice(0, 6) : []; } catch { return []; }
}
function readNicks(): Record<string, string> {
  try { const o = JSON.parse(LS.get("phron.nicks") ?? "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; }
}

function initialAddress(): string | null {
  const q = new URLSearchParams(window.location.search).get("wallet");
  if (q && SOLANA_ADDRESS.test(q)) return q;
  const saved = LS.get("phron.address");
  return saved && SOLANA_ADDRESS.test(saved) ? saved : null;
}
function initialSession(): Session | null {
  try {
    const s = JSON.parse(LS.get("phron.session") ?? "null");
    return s?.token && s?.address ? s : null;
  } catch { return null; }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(initialAddress);
  const [sample, setSample] = useState<string | null>(null);
  const [load, setLoad] = useState<Load>({ status: "idle" });
  const [preset, setPreset] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(initialSession);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [wallets, setWallets] = useState<string[]>(readWallets);
  const [nicks, setNicks] = useState<Record<string, string>>(readNicks);
  const [tourOpen, setTourOpen] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const say = useCallback((m: string) => {
    setToast(m);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const remember = useCallback((a: string) => {
    setWallets((prev) => {
      const next = [a, ...prev.filter((x) => x !== a)].slice(0, 6);
      LS.set("phron.wallets", JSON.stringify(next));
      return next;
    });
  }, []);
  useEffect(() => { if (address) remember(address); }, [address, remember]);
  const setNick = useCallback((a: string, n: string) => {
    setNicks((prev) => {
      const next = { ...prev };
      const v = n.trim().slice(0, 24);
      if (v) next[a] = v; else delete next[a];
      LS.set("phron.nicks", JSON.stringify(next));
      return next;
    });
  }, []);
  const forget = useCallback((a: string) => {
    setWallets((prev) => { const next = prev.filter((x) => x !== a); LS.set("phron.wallets", JSON.stringify(next)); return next; });
    LS.del(cacheKey(a, null));
  }, []);

  useEffect(() => { api.sample().then((s) => setSample(s.address)).catch(() => {}); }, []);

  // Land on Home when an address arrives from the URL (e.g. the link in an email).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("wallet")) {
      go("/home");
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!address) { setLoad({ status: "idle" }); return; }
    let live = true;
    const cached = readCache(address, preset);
    setLoad((l) => (l.status === "ready" && l.data.address === address ? { ...l, error: undefined } : cached ? { status: "ready", data: cached, stale: true } : { status: "loading" }));
    api.review(address, preset ?? undefined)
      .then((data) => { if (!live) return; setLoad({ status: "ready", data }); writeCache(address, preset, data); })
      .catch((e: ApiError) => { if (live) setLoad((l) => (l.status === "ready" ? { ...l, error: e.message } : { status: "error", message: e.message })); });
    return () => { live = false; };
  }, [address, preset, tick]);

  const open = useCallback((a: string) => {
    // A person with no saved wallet who has never seen the tour gets it once, right after their first connect.
    if (!tourDone() && readWallets().length === 0) setTourOpen(true);
    LS.set("phron.address", a);
    setPreset(null);
    setAddress(a);
    go("/home");
  }, []);

  const signOutSession = useCallback(() => { LS.del("phron.session"); setSession(null); }, []);

  const leave = useCallback(() => {
    LS.del("phron.address");
    clearCaches();
    signOutSession();
    setAddress(null);
    setPreset(null);
    go("/connect");
  }, [signOutSession]);

  const clearDevice = useCallback(() => {
    clearCaches();
    ["phron.address", "phron.session", "phron.wallets", "phron.nicks"].forEach((k) => LS.del(k));
    resetOnboarding(); setTourOpen(false);
    setWallets([]); setNicks({}); setSession(null); setAddress(null); setPreset(null);
    go("/connect");
  }, []);

  const connect = useCallback(async () => {
    setBusy(true);
    try {
      const w = await connectWallet();
      open(w.address);
    } finally { setBusy(false); }
  }, [open]);

  const ensureSession = useCallback(async (): Promise<Session> => {
    if (!address) throw new Error("Open a wallet first.");
    if (session && session.address === address) return session;
    if (activeAddress() !== address) {
      const w = await connectWallet();
      if (w.address !== address) throw new Error("Your wallet app is connected to a different address than the one you are viewing. Switch accounts in your wallet, or open that address.");
    }
    const n = await api.nonce(address);
    const signature = await signText(n.message);
    const v = await api.verify(address, n.nonce, signature);
    const s = { token: v.token, address: v.address };
    LS.set("phron.session", JSON.stringify(s));
    setSession(s);
    // Signing in is what opts a wallet in to being tracked: save today's check once.
    api.track(address, s.token).catch(() => {});
    return s;
  }, [address, session]);

  const value = useMemo<Ctx>(() => ({
    address,
    isSample: !!address && address === sample,
    sample,
    load,
    review: load.status === "ready" ? load.data : null,
    preset,
    session,
    isOwner: !!session && !!address && session.address === address,
    busy,
    toast,
    say,
    open,
    connect,
    leave,
    reload: () => setTick((t) => t + 1),
    previewPreset: setPreset,
    ensureSession,
    signOutSession,
    wallets, nicks, setNick, forget, clearDevice,
    tourOpen, startTour: () => setTourOpen(true), endTour: () => setTourOpen(false),
  }), [tourOpen, address, sample, load, preset, session, busy, toast, say, open, connect, leave, ensureSession, signOutSession, wallets, nicks, setNick, forget, clearDevice]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
