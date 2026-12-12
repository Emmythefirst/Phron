import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Logo } from "../components/ui";
import { RING_COLOR, RING_NAME, pct, usd } from "../format";
import { SNAP, type Day } from "../landingData";
import { go } from "../router";
import { useStore } from "../store";
import type { CoreRing as Ring } from "../types";
import "../landing.css";
import { RingStack } from "../components/RingStack";
import { useOrbit, useReturn, useReveal, useSmartHeader, useStandUp } from "../landingMotion";

const ATTR = "https://www.coingecko.com/en/api/?utm_source=phron&utm_medium=referral";
const RINGS: Ring[] = ["allocation", "exposure", "exitReady"];
const RADIUS: Record<Ring, number> = { allocation: 62, exposure: 48, exitReady: 34 };
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function jump(id: string) {
  return (e: MouseEvent) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
  };
}

function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

/** Kept and checked rule-days among the first `upto` days of the snapshot. */
function tally(upto: number, rings: Ring[] = RINGS) {
  let kept = 0, known = 0;
  for (const k of rings) SNAP.rings[k].slice(0, upto).forEach((s: Day) => { if (s !== "unknown") { known++; if (s === "ok") kept++; } });
  return { kept, known };
}

/* ---------- the rings, drawn from the real week ---------- */
function LiveRings({ shown, size, layered }: { shown: number; size: number; layered?: boolean }) {
  const label = RINGS.map((k) => {
    const t = tally(7, [k]);
    const gap = 7 - t.known;
    return `${RING_NAME[k]} kept ${t.kept} of ${t.known || 7} days${gap ? `, ${gap} without data` : ""}`;
  }).join(". ");
  const name = `Three rings, one segment per day, Sunday to today, for a public sample wallet. ${label}.`;
  const segments = (ring: Ring, ri: number) =>
    SNAP.rings[ring].map((s: Day, i: number) => {
      const on = i < shown;
      const color = s === "ok" ? RING_COLOR[ring] : s === "breach" ? "var(--breach)" : "var(--unknown)";
      const common = { cx: 74, cy: 74, r: RADIUS[ring], fill: "none", pathLength: 70, strokeDashoffset: -10 * i, transform: "rotate(-90 74 74)" };
      return (
        <g key={ring + i}>
          <circle {...common} style={{ stroke: "var(--surface2)" }} strokeWidth={9} strokeDasharray="8.6 61.4" />
          <circle {...common} className="lseg" strokeWidth={s === "unknown" ? 3 : 9} strokeDasharray={on ? "8.6 61.4" : "0 70"} style={{ stroke: color, transitionDelay: on ? `${ri * 70}ms` : "0ms" }} />
        </g>
      );
    });
  // layered: one sheet per ring, so they can be pulled apart in depth
  if (layered) {
    return (
      <div className="orb3d" role="img" aria-label={name}>
        {RINGS.map((ring, ri) => <svg key={ring} className="orb-layer" viewBox="0 0 148 148" aria-hidden="true">{segments(ring, ri)}</svg>)}
      </div>
    );
  }
  return (
    <svg className="lrings" width={size} height={size} viewBox="0 0 148 148" role="img" aria-label={name}>
      {RINGS.map((ring, ri) => segments(ring, ri))}
    </svg>
  );
}

function Legend({ upto }: { upto: number }) {
  return (
    <div className="llegend">
      {RINGS.map((k) => {
        const t = tally(upto, [k]);
        return (
          <div key={k} className="lleg">
            <span className="ldot" style={{ background: RING_COLOR[k] }} />
            <div><div className="rt">{RING_NAME[k]}</div><div className="rs num">{t.known === 0 ? "No data yet" : `${t.kept} of ${t.known} ${t.known === 1 ? "day" : "days"}`}</div></div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- hero: the week replays once, day by day ---------- */
function useReplay(total: number) {
  const [day, setDay] = useState(0);
  const timers = useRef<number[]>([]);
  const play = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    if (reduced()) { setDay(total); return; }
    setDay(0);
    for (let d = 1; d <= total; d++) timers.current.push(window.setTimeout(() => setDay(d), 700 + d * 560));
  }, [total]);
  useEffect(() => { play(); return () => timers.current.forEach(clearTimeout); }, [play]);
  return { day, play };
}

function HeroScene() {
  const { day, play } = useReplay(7);
  const t = tally(day);
  const orb = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  useOrbit(orb);
  useReturn(scene, { back: play }); // the week counts itself again each time you scroll back up to it
  return (
    <div className="hstage" ref={scene}>
      <div className="hstage-top">
        <span className="mono sub">Sample wallet {SNAP.wallet}</span>
        <button className="btn btn-ghost btn-sm auto" onClick={play}>Replay the week</button>
      </div>
      <div className="hbody">
        <div className="orb" ref={orb}><LiveRings shown={day} size={340} layered /></div>
        <div className="feed">
          {SNAP.events.map((e) => (
            <div key={e.text} className={`fitem${day > e.day ? " on" : ""}${"bad" in e && e.bad ? " bad" : ""}`}>
              <span className="fday num">{SNAP.days[e.day]}</span>
              <span className="rt">{e.text}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="axis" aria-hidden="true">
        {SNAP.days.map((d, i) => <span key={d} className={i < day ? (i === day - 1 ? "on now" : "on") : ""}>{d}</span>)}
      </div>
      <div className="hcount" aria-live="polite">
        {day === 0 ? <span className="dim">Reading the week…</span> : <><span className="num">{t.kept} of {t.known}</span> rule-days kept.</>}
      </div>
    </div>
  );
}

/* ---------- the story: five steps drive one sticky stage ---------- */
const STEPS = [
  { t: "You write the limits.", d: "Five numbers: the most one token may take, a stablecoin floor, token age, top-10 holders and exit cost. Move one and see what it would have meant." },
  { t: "Phron counts every day against them.", d: "Three rings, one segment a day. A filled segment is kept, a red one is broken, grey is a day it could not check, never a guess." },
  { t: "It names a break the day it happens.", d: "Today this wallet is 98.6% one token against a 20% limit, and two of its tokens have no sell route at all." },
  { t: "It prices the way out.", d: "A Jupiter quote at the size you would sell, so paper value is never mistaken for money you can take out." },
  { t: "Every Monday, one review.", d: "Start, deposits, trades and costs add up to the week's total. Hindsight is labelled as hindsight." },
];

function LimitsPanel() {
  const [limit, setLimit] = useState(20);
  const c = SNAP.limits.find((l) => l.limit === limit) ?? SNAP.limits[1];
  const kept = c.of - c.broken;
  return (
    <div className="lpanel">
      <div className="lbl">If your biggest-token limit had been</div>
      <div className="seg" role="group" aria-label="Single-token limit" style={{ marginTop: 10 }}>
        {SNAP.limits.map((l) => (
          <button key={l.limit} className={l.limit === limit ? "on" : ""} aria-pressed={l.limit === limit} onClick={() => setLimit(l.limit)}>{l.limit}%</button>
        ))}
      </div>
      <div className="lkept"><span className="num">{kept} of {c.of}</span> days kept</div>
      <div className="track" style={{ height: 6 }}>
        <div className="fill" style={{ height: 6, width: "100%", background: "var(--kept)", transform: `scaleX(${kept / c.of})`, transition: "transform 320ms var(--out)" }} />
      </div>
      <p className="cap" style={{ margin: "10px 0 0" }}>Over the {c.of} days Phron looked at. This describes the past. It is not advice on where to set it.</p>
    </div>
  );
}

function RingsPane({ step }: { step: number }) {
  const shown = step === 0 ? 0 : step === 1 ? 6 : 7;
  return (
    <div className="pane">
      <div className="pane-rings">
        <LiveRings shown={shown} size={400} />
        <Legend upto={shown} />
      </div>
      <div key={step} className="in2">
        {step === 0 && <LimitsPanel />}
        {step === 1 && <div className="lpanel"><div className="rt">Days counted so far</div><p className="cap" style={{ margin: "6px 0 0" }}>Exposure and token age were checked all six days. Exit cost was not, because holder and exit data are only known for days Phron has saved a check. Those days stay grey.</p></div>}
        {step === 2 && (
          <div className="lpanel flush">
            {SNAP.needs.map((n) => (
              <div key={n.title} className="lrow">
                <div className="grow1"><div className="rt">{n.title}</div><div className="rs">{n.sub}</div></div>
                <span className={n.tone === "bad" ? "badge b-bad" : "badge b-warn"}>{n.ring}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ExitPane() {
  const s = SNAP.scenarios.trim;
  const limit = SNAP.rules.maxSingleTokenPct;
  return (
    <div className="pane in2">
      <div className="lpanel">
        <div className="lbl">Selling {SNAP.top.symbol}, by size</div>
        <div style={{ marginTop: 8 }}>
          {SNAP.exits.map((e, i) => (
            <div key={e.fraction} className="lad">
              <span className="num rt" style={{ fontWeight: 400, minWidth: 48 }}>{usd(e.paper)}</span>
              <div className="track grow1"><div className="fill gr" style={{ width: `${Math.max(5, (e.cost / 2) * 100)}%`, background: i === SNAP.exits.length - 1 ? "var(--kept)" : "var(--blue)", animationDelay: `${120 + i * 90}ms` }} /></div>
              <span className="num rt" style={{ minWidth: 44, textAlign: "right" }}>{pct(e.cost)}</span>
            </div>
          ))}
        </div>
        <p className="cap" style={{ margin: "6px 0 0" }}>Cost against the CoinGecko price, from a live Jupiter quote.</p>
      </div>
      <div className="lpanel">
        <div className="lshare-head"><span className="rt">Trim to your limit</span><span className="num rt">{pct(s.shareBefore, 0)} to {pct(s.shareAfter, 0)}</span></div>
        <div className="track sharebar">
          <div className="fill" style={{ width: "100%", background: "var(--line2)", transform: `scaleX(${s.shareBefore / 100})` }} />
          <div className="fill gr" style={{ width: "100%", background: "var(--blue)", transform: `scaleX(${s.shareAfter / 100})`, animationDelay: "160ms" }} />
          <span className="tick" style={{ left: `${limit}%`, top: -4, height: 14 }} />
        </div>
        <div className="cap" style={{ marginTop: 6 }}>Your limit is {limit}%, marked by the tick.</div>
        <div className="kvs">
          <div className="kv2"><span className="rs">You sell</span><span className="num rt">{usd(s.paper)} of {SNAP.top.symbol}</span></div>
          <div className="kv2"><span className="rs">You receive, about</span><span className="num rt">{usd(s.receive)} in USDC</span></div>
          <div className="kv2"><span className="rs">Exit cost</span><span className="num rt">{pct(s.cost)}</span></div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12 }}>
          <span className="badge b-ok">Biggest single token: Broken → Kept</span>
          <span className="badge b-ok">USDC floor: Broken → Kept</span>
        </div>
      </div>
    </div>
  );
}

function WeekPane() {
  const w = SNAP.week;
  const rows: [string, number][] = [
    ["If you had changed nothing", w.market],
    ["Your trades, before costs", w.trades],
    ["Swap costs", -w.costs],
  ];
  const max = Math.max(...rows.map(([, v]) => Math.abs(v)));
  return (
    <div className="pane in2">
      <div className="lpanel">
        <div className="lbl sub" style={{ fontWeight: 400 }}>Net result, week of {w.label}</div>
        <div className="lnet num">{usd(w.net, { sign: true, cents: true })}</div>
        <div className="rs">{w.swaps} swaps, {usd(w.added, { cents: true })} added, {usd(w.withdrawn, { cents: true })} withdrawn. Started at {usd(w.start, { cents: true })}, ended at {usd(w.end, { cents: true })}.</div>
      </div>
      <div className="lpanel">
        {rows.map(([k, v], i) => (
          <div key={k} className="wrow">
            <span className="rt" style={{ fontWeight: 400, color: "var(--ink2)" }}>{k}</span>
            <span className="num rt" style={{ color: v > 0 ? "var(--ok-ink)" : "var(--ink)" }}>{usd(v, { sign: true, cents: true })}</span>
            <div className="track wtrack"><div className="fill gr" style={{ width: `${Math.max(1, (Math.abs(v) / max) * 100)}%`, background: v > 0 ? "var(--ok-ink)" : "var(--kept)", animationDelay: `${100 + i * 90}ms` }} /></div>
          </div>
        ))}
        <p className="cap" style={{ margin: "10px 0 0" }}>Hindsight, not advice. This compares what happened with simply holding. It does not say what to do next.</p>
      </div>
    </div>
  );
}

function Stage({ step }: { step: number }) {
  return (
    <div className="stagecard">
      {step <= 2 ? <RingsPane step={step} /> : step === 3 ? <ExitPane key="exit" /> : <WeekPane key="week" />}
    </div>
  );
}

function Story() {
  const wide = useMedia("(min-width: 900px)");
  const [active, setActive] = useState(0);
  const els = useRef<(HTMLLIElement | null)[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!wide || reduced()) return;
    stage.current?.firstElementChild?.animate(
      [{ transform: "perspective(1100px) rotateY(-11deg) translateZ(-50px)", opacity: 0.55 }, { transform: "none", opacity: 1 }],
      { duration: 560, easing: "cubic-bezier(.22,1,.36,1)" },
    );
  }, [active, wide]);
  useEffect(() => {
    if (!wide) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step)); }),
      { rootMargin: "-45% 0px -45% 0px" },
    );
    els.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [wide]);
  return (
    <section id="how" className="wrap story">
      <h2 className="h2l">One real week, counted day by day. <span className="dim">A public wallet, read from the chain on {SNAP.captured}.</span></h2>
      <div className="story-grid">
        <ol className="steps">
          {STEPS.map((s, i) => (
            <li key={s.t} data-step={i} ref={(el) => { els.current[i] = el; }} className={!wide || active === i ? "step on" : "step"}>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
              {!wide && <Stage step={i} />}
            </li>
          ))}
        </ol>
        {wide && <div className="stage-wrap" ref={stage}><Stage step={active} /></div>}
      </div>
      <p className="cap" style={{ margin: "24px 0 0" }}>
        Sample: public wallet {SNAP.wallet}, captured {SNAP.captured}. Balances, trades and holders: <a href={ATTR} target="_blank" rel="noopener noreferrer" className="ul">Powered by CoinGecko API</a>. Swap quotes from Jupiter.
      </p>
    </section>
  );
}

const LEAVES_OUT = [
  ["No trade tips.", "It shows what a fix would cost. Whether to make it is your call."],
  ["No safety ratings.", "It reports pool age, holder spread and mint authority, not a score."],
  ["No leverage or automation.", "Nothing trades for you, and nothing is borrowed."],
  ["No custody.", "Your keys stay in your wallet. Phron only reads public data."],
];
const HOW = [
  ["1", "Paste your address", "Phron reads public balances, trades and prices. Reading needs no signature."],
  ["2", "Pick your limits", "Start from Careful, Balanced or Bold, then change any number."],
  ["3", "Read your review", "Rings each day and a review each week. Alerts only if you turn them on."],
];

export default function Landing() {
  const { open, sample, address } = useStore();
  const trySample = () => (sample ? open(sample) : go("/connect"));
  const page = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const cta = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  // taking the class off again restarts the headline and ring entrances
  useReturn(hero, { away: () => hero.current?.classList.add("away"), back: () => hero.current?.classList.remove("away") });
  const headerState = useSmartHeader(header);
  useReveal(page);
  useStandUp(cta);
  const primary = () => go(address ? "/home" : "/connect");
  return (
    <div id="landing" ref={page}>
      <header ref={header} className="lhead" data-state={headerState} onFocus={() => headerState === "hidden" && window.scrollBy(0, -8)}>
        <div className="wrap">
          <div className="ln">
            <div className="brand"><Logo />Phron</div>
            <nav aria-label="Page"><a href="#/" onClick={jump("how")}>How it works</a><a href="#/" onClick={jump("limits")}>What it leaves out</a><a href="#/" onClick={jump("faq")}>Questions</a></nav>
            <div className="ln-actions">
              <button className="btn btn-ghost btn-sm2 auto" onClick={trySample}>Sample wallet</button>
              <button className="btn btn-inv btn-sm2 auto" onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
            </div>
          </div>
        </div>
      </header>
      <div className="topband">
        <section className="wrap hero" ref={hero}>
          <div className="hero-copy">
            <h1 className="h1l">
              <span className="ln-line"><span style={{ ["--l" as string]: 0 }}>Did your wallet</span></span>
              <span className="ln-line"><span style={{ ["--l" as string]: 1 }}>keep to your own rules</span></span>
              <span className="ln-line"><span style={{ ["--l" as string]: 2 }}>this week?</span></span>
              <span className="ln-line"><span style={{ ["--l" as string]: 3 }}><span className="dim">Phron counts the days.</span></span></span>
            </h1>
            <p className="lede in" style={{ ["--i" as string]: 4 }}>Paste a Solana address. Set limits for size, cash and exit cost. Phron checks every day and sends one calm review a week.</p>
            <div className="in actions" style={{ ["--i" as string]: 5 }}>
              <button className="btn btn-primary btn-lg auto" onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
              <button className="btn btn-secondary btn-lg auto" onClick={trySample}>Try a sample wallet</button>
            </div>
            <p className="note-line in" style={{ ["--i" as string]: 6 }}>Phron reads public data. You sign only to save rules or to swap.</p>
          </div>
          <div className="hero-scene"><div className="enter3d"><HeroScene /></div></div>
        </section>
      </div>

      <RingStack />

      <Story />

      <section id="limits" className="band">
        <div className="wrap band-grid">
          <h2 className="h2l" data-reveal="up">Phron stays out of your decisions.</h2>
          <ul className="band-list">
            {LEAVES_OUT.map(([t, d], i) => <li key={t} data-reveal="side" style={{ ["--d" as string]: i }}><strong>{t}</strong><span>{d}</span></li>)}
          </ul>
        </div>
      </section>

      <section className="wrap how">
        <h2 className="h2l" data-reveal="up" style={{ maxWidth: 640 }}>Three steps, then Mondays take care of themselves.</h2>
        <div className="how-grid">
          {HOW.map(([n, t, d], i) => (
            <div key={n} className="how-step" data-reveal="flip" style={{ ["--d" as string]: i }}>
              <span className="num how-n">{n}</span>
              <div className="how-t">{t}</div>
              <div className="how-d">{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="wrap faq-sec">
        <div className="faq-grid">
          <h2 className="h2l" data-reveal="up">Questions <span className="dim">people ask first.</span></h2>
          <div className="faq">
            <details open><summary>Does Phron need my private key?</summary><p>No. It reads your public address. If you choose to act on an option, the swap is approved inside your own wallet.</p></details>
            <details><summary>Where do the numbers come from?</summary><p>Balances, trades, prices and holder data come from the <a href={ATTR} target="_blank" rel="noopener noreferrer" className="ul">CoinGecko API</a>. Exit quotes come from Jupiter. Phron does the arithmetic and shows its working.</p></details>
            <details><summary>What about days before I connected?</summary><p>Phron rebuilds earlier days from your transfers and trades where it can. Days it cannot check stay grey and are left out of the count, so a new wallet is never marked as broken by guesswork.</p></details>
            <details><summary>Will it tell me what to buy or sell?</summary><p>No. It tells you whether you kept to your own limits and what changing course would cost. It is not financial advice.</p></details>
          </div>
        </div>
      </section>

      <section className="wrap cta-sec">
        <div className="cta" ref={cta}>
          <h2>Check your first week. <span>It takes one address.</span></h2>
          <div className="cta-side">
            <p>See your rings, your review and what each fix would cost. Nothing moves unless you approve it.</p>
            <div className="actions">
              <button className="btn btn-lg auto cta-w" onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
              <button className="btn btn-lg auto cta-o" onClick={trySample}>Try a sample wallet</button>
            </div>
          </div>
        </div>
      </section>

      <footer className="wrap lfoot">
        <div className="lfoot-top">
          <div className="lfoot-brand"><div className="brand"><Logo />Phron</div><p>A weekly check of your Solana wallet against your own rules.</p></div>
          <div className="lfoot-cols">
            <div><div className="rt">Product</div><a className="flink" href="#/connect">Connect a wallet</a><a className="flink" href="https://github.com/Emmythefirst/Phron" target="_blank" rel="noopener noreferrer">Source on GitHub</a></div>
            <div><div className="rt">On this page</div><a className="flink" href="#/" onClick={jump("how")}>How it works</a><a className="flink" href="#/" onClick={jump("limits")}>What it leaves out</a><a className="flink" href="#/" onClick={jump("faq")}>Questions</a></div>
          </div>
        </div>
        <div className="lfoot-bot">
          <span>© 2026 Phron. Not financial advice.</span>
          <span>Balances, trades and holders: <a href={ATTR} target="_blank" rel="noopener noreferrer" className="ul">Powered by CoinGecko API</a>. Swap quotes from Jupiter.</span>
        </div>
      </footer>
    </div>
  );
}
