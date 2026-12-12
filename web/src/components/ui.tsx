import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { go, type Route } from "../router";
import { useStore } from "../store";
import { activeRings } from "../metrics";
import { RING_COLOR, RING_NAME, RULE_RING, ago, initial, initials, safeLogo, short, tint, weekday } from "../format";
import type { Attribution, DayStatus, Review, Ring } from "../types";

/* ---------- icons (same 20px stroke set as the design) ---------- */
const I = ({ children, size = 20 }: { children: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const Icon = {
  chevron: (s = 16) => <I size={s}><path d="m8 4.5 5.5 5.5L8 15.5" /></I>,
  back: () => <I><path d="M12 4.5 6.5 10l5.5 5.5" /></I>,
  home: () => <I><path d="M3.5 9 10 3.5 16.5 9v6.5a1 1 0 0 1-1 1h-3.5v-4.5h-4v4.5H4.5a1 1 0 0 1-1-1Z" /></I>,
  holdings: () => <I><path d="M3 6.5A2 2 0 0 1 5 4.5h9.5a1 1 0 0 1 1 1V7" /><path d="M3 6.5V14a2 2 0 0 0 2 2h10a1 1 0 0 0 1-1V8.5a1 1 0 0 0-1-1H5a2 2 0 0 1-2-1Z" /><circle cx="13" cy="11.7" r=".6" fill="currentColor" /></I>,
  insights: () => <I><path d="M4 15.5V9.5M8.5 15.5V5M13 15.5v-7M17 15.5V11" /></I>,
  you: () => <I><circle cx="10" cy="7" r="3" /><path d="M4 16.5c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5" /></I>,
  timeline: () => <I><path d="M6 4v12" /><circle cx="6" cy="6" r="1.6" /><circle cx="6" cy="14" r="1.6" /><path d="M10 6h6M10 14h6" /></I>,
  rules: () => <I><path d="M4 6h7M15 6h1M4 14h1M9 14h7" /><circle cx="13" cy="6" r="2" /><circle cx="7" cy="14" r="2" /></I>,
  eye: () => <I><path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" /><circle cx="10" cy="10" r="2.2" /></I>,
  lock: () => <I><rect x="4.5" y="9" width="11" height="7.5" rx="2" /><path d="M7 9V7a3 3 0 0 1 6 0v2" /></I>,
  shield: () => <I><path d="M10 3.5 4.5 5.5v4.2c0 3.2 2.3 5.6 5.5 6.8 3.2-1.2 5.5-3.6 5.5-6.8V5.5Z" /><path d="m7.6 10 1.8 1.8 3-3.4" /></I>,
  mail: () => <I><rect x="3" y="5" width="14" height="10.5" rx="2" /><path d="m3.8 6.2 6.2 4.6 6.2-4.6" /></I>,
  sun: () => <I><circle cx="10" cy="10" r="3.2" /><path d="M10 2.8v1.6M10 15.6v1.6M2.8 10h1.6M15.6 10h1.6M4.9 4.9 6 6M14 14l1.1 1.1M15.1 4.9 14 6M6 14l-1.1 1.1" /></I>,
  moon: () => <I><path d="M16.2 11.8A6.5 6.5 0 0 1 8.2 3.8a6.5 6.5 0 1 0 8 8Z" /></I>,
  bell: () => <I><path d="M5.5 14.5V9a4.5 4.5 0 0 1 9 0v5.5l1 1h-11Z" /><path d="M8.5 17a1.6 1.6 0 0 0 3 0" /></I>,
};

export const Logo = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden="true"><rect width="22" height="22" rx="6" style={{ fill: "var(--kept)" }} /><path d="M8 16V6.5h3.2a2.9 2.9 0 0 1 0 5.8H8" fill="none" style={{ stroke: "var(--on-kept)" }} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

/* ---------- chrome ---------- */
export function Top({ back }: { back?: { to: string; label: string } }) {
  const { address, load, reload, nicks } = useStore();
  return (
    <>
    <div className="top" style={back ? { paddingTop: 8 } : undefined}>
      {back ? (
        <a className="back" href={`#${back.to}`}>{Icon.back()}{back.label}</a>
      ) : (
        <a className="brand" href="#/" aria-label="Phron, back to the home page"><Logo />Phron</a>
      )}
      {address && (
        // who you are looking at, shown for orientation only: the You tab is where it is managed
        <span className="addr-id" role="img" aria-label={`Viewing ${nicks[address] ?? short(address)}`}>
          <Avatar address={address} label={nicks[address]} size={40} />
        </span>
      )}
    </div>
    {load.status === "ready" && load.error && (
      <div className="stalenote" role="status">
        Could not refresh. Showing your last saved check, updated {ago(load.data.generatedAt)}.{" "}
        <button className="linkbtn" onClick={reload}>Try again</button>
      </div>
    )}
    </>
  );
}

const TABS: { to: string; label: string; icon: () => ReactNode; names: Route["name"][] }[] = [
  { to: "/home", label: "Overview", icon: Icon.home, names: ["home", "options"] },
  { to: "/portfolio", label: "Portfolio", icon: Icon.holdings, names: ["portfolio", "token"] },
  { to: "/insights", label: "Insights", icon: Icon.insights, names: ["insights", "digest"] },
  { to: "/rules", label: "Rules", icon: Icon.rules, names: ["rules", "rule"] },
  { to: "/you", label: "You", icon: Icon.you, names: ["you", "email"] },
];
export function TabBar({ route }: { route: Route }) {
  const nav = useRef<HTMLElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number; ready: boolean } | null>(null);
  const activeTo = TABS.find((t) => t.names.includes(route.name))?.to;
  useLayoutEffect(() => {
    const place = (animate: boolean) => {
      const el = nav.current?.querySelector<HTMLElement>(".tab.on");
      if (!el) { setInd(null); return; }
      setInd((p) => ({ x: el.offsetLeft, w: el.offsetWidth, ready: animate || (p?.ready ?? false) }));
    };
    place(false);
    // enable the slide only after the first placement, so the pill never flies in from the corner on load
    const t = requestAnimationFrame(() => setInd((p) => (p ? { ...p, ready: true } : p)));
    const onResize = () => place(false);
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(t); window.removeEventListener("resize", onResize); };
  }, [activeTo]);
  return (
    <nav className="tabbar" aria-label="Main" ref={nav}>
      {ind && <span className={ind.ready ? "tab-ind slide" : "tab-ind"} style={{ width: ind.w, transform: `translateX(${ind.x}px)` }} aria-hidden="true" />}
      {TABS.map((t) => {
        const on = t.names.includes(route.name);
        return <a key={t.to} className={on ? "tab on" : "tab"} href={`#${t.to}`} aria-current={on ? "page" : undefined}>{t.icon()}{t.label}</a>;
      })}
    </nav>
  );
}

/* ---------- attribution (CoinGecko guide: visible, next to the data, never for other providers' data) ---------- */
const FALLBACK: Attribution = {
  data: { prefix: "Powered by", label: "CoinGecko API", url: "https://www.coingecko.com/en/api/?utm_source=phron&utm_medium=referral", plainText: "Powered by CoinGecko API" },
  quotes: { prefix: "Swap quotes from", label: "Jupiter", url: "https://jup.ag", plainText: "Swap quotes from Jupiter" },
  disclaimer: "Phron reports on your own wallet and your own rules. It is not financial advice.",
};
export function Credit({ show = ["data"], note, center }: { show?: ("data" | "quotes")[]; note?: ReactNode; center?: boolean }) {
  const { review } = useStore();
  const a = review?.attribution ?? FALLBACK;
  const parts = show.map((k) => (
    <span key={k}>{a[k].prefix} <a href={a[k].url} target="_blank" rel="noopener noreferrer">{a[k].label}</a></span>
  ));
  return (
    <p className={center ? "credit center" : "credit"}>
      {note ? <>{note} </> : null}
      {parts.map((p, i) => <span key={i}>{i > 0 ? ". " : ""}{p}</span>)}.
    </p>
  );
}
export function Disclaimer() {
  const { review } = useStore();
  return <p className="credit">{(review?.attribution ?? FALLBACK).disclaimer}</p>;
}

/* ---------- first-visit reveal ---------- */
/** A screen plays its entrance the first time it shows content in a session. Moving between tabs afterwards is instant. */
const seen = new Set<string>();
const RevealCtx = createContext(true);
export function Screen({ name, children }: { name: string; children: ReactNode }) {
  const { load } = useStore();
  const [first] = useState(() => !seen.has(name));
  const ready = load.status === "ready" || name === "connect";
  useEffect(() => { if (ready) seen.add(name); }, [ready, name]);
  return <RevealCtx.Provider value={first}><div className={first ? "screen" : "screen still"}>{children}</div></RevealCtx.Provider>;
}

/** Toast that eases in and out. Stays mounted briefly after `text` clears so the exit can play. */
export function Toast({ text }: { text: string | null }) {
  const [shown, setShown] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (text) {
      setShown(text);
      let b = 0;
      const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setOpen(true)); });
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }
    setOpen(false);
    const t = window.setTimeout(() => setShown(null), 200);
    return () => window.clearTimeout(t);
  }, [text]);
  if (!shown) return null;
  return <div className={open ? "toast on" : "toast"} role="status">{shown}</div>;
}

/* ---------- small pieces ---------- */
/** Counts up once when it first shows. Honours reduced motion; the final value is always in the DOM text for assistive tech. */
export function CountUp({ value, format = (n: number) => String(Math.round(n)), ms = 700 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const first = useContext(RevealCtx);
  const still = !first || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [shown, setShown] = useState(() => (still ? value : 0));
  const from = useRef(shown);
  useEffect(() => {
    if (still) { setShown(value); return; }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - t, 4);
      const v = a + (value - a) * e;
      setShown(v);
      from.current = v;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, still]);
  return <span className="num" aria-label={format(value)}>{format(shown)}</span>;
}

export function Badge({ tone, children }: { tone: "ok" | "warn" | "bad" | "info" | "mute"; children: ReactNode }) {
  return <span className={`badge b-${tone}`}>{children}</span>;
}

export function Token({ symbol, kind, size = 36, src }: { symbol: string | null; kind?: string; size?: number; src?: string | null }) {
  const t = tint(symbol, kind);
  const logo = safeLogo(src);
  const [failed, setFailed] = useState(false);
  const round = size > 36 ? { borderRadius: 12, fontSize: 17 } : null;
  if (logo && !failed) {
    return (
      <span className="tok tok-img" style={{ width: size, height: size, ...round }}>
        <img src={logo} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      </span>
    );
  }
  return <span className="tok" style={{ background: t.bg, color: t.fg, width: size, height: size, ...round }}>{initial(symbol)}</span>;
}

/** Tiny price trend: the last 14 daily closes. Direction is shown by colour and spelled out for assistive tech. */
export function Spark({ values, w = 72, h = 24 }: { values: number[]; w?: number; h?: number }) {
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min || 1;
  const pad = 3;
  const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (w - pad * 2), pad + (1 - (v - min) / span) * (h - pad * 2)]);
  const first = values[0], last = values[values.length - 1];
  const change = ((last - first) / first) * 100;
  const color = change >= 0 ? "var(--ok-ink)" : "var(--bad-ink)";
  const [lx, ly] = pts[pts.length - 1];
  return (
    <svg className="spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Price over the last ${values.length} days: ${change >= 0 ? "up" : "down"} ${Math.abs(change).toFixed(change > -10 && change < 10 ? 1 : 0)}%`}>
      <polyline points={pts.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ")} fill="none" pathLength={1} style={{ stroke: color }} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2.2" style={{ fill: color }} />
    </svg>
  );
}

const AVATAR_HUES = [8, 22, 38, 52, 150, 168, 190, 205, 215];
/** A calm, deterministic picture for a wallet: two hues chosen from its address, never violet. */
export function Avatar({ address, label, size = 44 }: { address: string; label?: string | null; size?: number }) {
  let h = 0;
  for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) >>> 0;
  const a = AVATAR_HUES[h % AVATAR_HUES.length], b = AVATAR_HUES[(h >>> 8) % AVATAR_HUES.length];
  const text = initials(label, address);
  return (
    <span className="avatar" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * (text.length > 1 ? 0.36 : 0.42)), background: `linear-gradient(135deg, hsl(${a} 70% 62%), hsl(${b} 65% 48%))` }}>
      {text}
    </span>
  );
}

export function Chevron() { return <span className="sub chev">{Icon.chevron()}</span>; }

export function Skeleton({ h = 20, w = "100%", mt = 0 }: { h?: number; w?: number | string; mt?: number }) {
  return <div className="skel" style={{ height: h, width: w, marginTop: mt }} aria-hidden="true" />;
}

export function Loading({ label = "Reading your wallet", wide }: { label?: string; wide?: boolean }) {
  return (
    <main className={wide ? "pad wide" : "pad"} role="status" aria-live="polite" style={{ paddingTop: 20 }}>
      <span className="sr">{label}</span>
      <Skeleton h={wide ? 88 : 64} w="90%" />
      {wide ? (
        <div className="cols">
          <div className="col-l"><Skeleton h={220} /></div>
          <div className="col-r"><Skeleton h={20} w="40%" /><Skeleton h={228} mt={10} /></div>
        </div>
      ) : (
        <>
          <Skeleton h={190} mt={16} />
          <Skeleton h={20} w="40%" mt={24} />
          <Skeleton h={168} mt={10} />
        </>
      )}
      <p className="cap" style={{ marginTop: 16 }}>{label}. A new wallet takes up to half a minute the first time.</p>
    </main>
  );
}

export function ErrorView({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { leave } = useStore();
  return (
    <>
    <Top />
    <main className="pad" style={{ paddingTop: 4 }} role="alert">
      <h1 className="h1">That did not work. <span className="dim">{message}</span></h1>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 20 }}>
        {onRetry && <button className="btn btn-primary" onClick={onRetry}>Try again</button>}
        <button className="btn btn-secondary" onClick={leave}>Use a different wallet</button>
      </div>
    </main>
    </>
  );
}

/** Gate for any screen that needs the review: shows loading and error states, passes data on. */
export function Gate({ children, wide }: { children: (r: Review) => ReactNode; wide?: boolean }) {
  const { load, reload, address } = useStore();
  if (!address) { go("/connect"); return null; }
  if (load.status === "error") return <ErrorView message={load.message} onRetry={reload} />;
  if (load.status !== "ready") return <Loading wide={wide} />;
  return <>{children(load.data)}</>;
}

/* ---------- rings and day cells ---------- */
export type RingDays = Record<Ring, DayStatus[]>;

/** Last seven days per ring: breach if any rule of that ring broke, ok if any was checked, otherwise unknown. */
export function ringDays(r: Review, end: number = r.dayTs.length - 1): RingDays {
  const out: RingDays = { allocation: [], exposure: [], exitReady: [], habits: [] };
  const active = activeRings(r);
  const hi = Math.max(0, Math.min(end, r.dayTs.length - 1));
  const cnt = Math.min(7, hi + 1);
  const idx = Array.from({ length: cnt }, (_, k) => hi - cnt + 1 + k);
  active.forEach((ring) => {
    out[ring] = idx.map((i) => {
      const s = r.ruleHistories.filter((h) => RULE_RING[h.rule] === ring).map((h) => h.days[i]);
      if (s.includes("breach")) return "breach";
      if (s.includes("ok")) return "ok";
      return "unknown";
    });
  });
  return out;
}
/** The calendar day of each of the seven entries ending at `end` (a saved midnight check describes the day before it). */
export function lastSevenTs(r: Review, end: number = r.dayTs.length - 1): number[] {
  const last = r.dayTs.length - 1;
  const lo = Math.max(0, end - 6);
  return r.dayTs.slice(lo, end + 1).map((t, k) => (lo + k >= last ? t : t - 86400));
}

const BROKEN = "var(--breach-ring)";
const RING_W = 11, RING_GAP = 3;
const UNKNOWN = "var(--unknown)";

export function Rings({ days, labelTs, size = 148, hot, layered }: { days: RingDays; labelTs: number[]; size?: number; hot?: Ring | null; layered?: boolean }) {
  // with the habits ring on, four have to share the space: a little thinner and closer
  const four = days.habits.length > 0;
  const ringW = four ? 9.5 : RING_W;
  const order: { ring: Ring; r: number }[] = four
    ? [{ ring: "allocation", r: 66 }, { ring: "exposure", r: 53 }, { ring: "exitReady", r: 40 }, { ring: "habits", r: 27 }]
    : [{ ring: "allocation", r: 65 }, { ring: "exposure", r: 49 }, { ring: "exitReady", r: 33 }];
  const label = order.map(({ ring }) => {
    const d = days[ring];
    const kept = d.filter((x) => x === "ok").length;
    const known = d.filter((x) => x !== "unknown").length;
    return `${RING_NAME[ring]} kept ${kept} of ${known || d.length} days${known < d.length ? `, ${d.length - known} without data` : ""}`;
  }).join(". ");
  const segments = ({ ring, r }: { ring: Ring; r: number }) =>
    days[ring].map((st, i) => {
          const w = st === "unknown" ? 3 : ringW;
          // the circle is 70 units round, 10 a day; a rounded end sticks out by half the stroke, so it is taken off the dash
          const unit = (2 * Math.PI * r) / 70;
          const cap = w / 2 / unit, gap = RING_GAP / unit;
          const dash = Math.max(0.01, 10 - 2 * cap - gap);
          return (
            <circle
              key={ring + i}
              className="ringseg"
              style={{ opacity: hot && hot !== ring ? 0.18 : 1, stroke: st === "ok" ? RING_COLOR[ring] : st === "breach" ? BROKEN : UNKNOWN, ["--s" as string]: i }}
              cx="74" cy="74" r={r} fill="none" pathLength="70"
              strokeDashoffset={-(10 * i + cap + gap / 2)} transform="rotate(-90 74 74)"
              strokeWidth={w} strokeLinecap="round"
              strokeDasharray={`${dash} ${70 - dash}`}
            />
          );
        });
  const name = `${order.length === 4 ? "Four" : "Three"} rings, one segment per day, ${labelTs.length ? weekday(labelTs[0]) + " to " + weekday(labelTs[labelTs.length - 1]) : "last 7 days"}. ${label}.`;
  if (layered) {
    return (
      <div className="orb3d" role="img" aria-label={name} style={{ width: size, height: size }}>
        {order.map((o) => <svg key={o.ring} className="orb-layer" viewBox="0 0 148 148" aria-hidden="true">{segments(o)}</svg>)}
      </div>
    );
  }
  return (
    <svg className="ringsvg" width={size} height={size} viewBox="0 0 148 148" role="img" aria-label={name} style={{ flex: "none" }}>
      {order.map((o) => segments(o))}
    </svg>
  );
}

export function Cells({ days, size = 16, label }: { days: DayStatus[]; size?: number; label: string }) {
  return (
    <div style={{ display: "flex", gap: 4 }} role="img" aria-label={label}>
      {days.map((s, i) => (
        <span key={i} className={`cell ${s === "ok" ? "c-k" : s === "breach" ? "c-b" : "c-u"}`} style={{ width: size, height: size }} />
      ))}
    </div>
  );
}

export function Legend() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
      <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mark3" aria-hidden="true">{(["allocation", "exposure", "exitReady"] as Ring[]).map((k) => <i key={k} style={{ background: RING_COLOR[k] }} />)}</span>Kept</span>
      <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span className="mark" style={{ background: BROKEN }} />Broken</span>
      <span className="cap" style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ width: 10, height: 3, borderRadius: 2, background: "var(--line2)" }} />No data yet</span>
    </div>
  );
}
