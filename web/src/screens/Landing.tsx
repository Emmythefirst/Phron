import type { CSSProperties, ReactNode } from "react";
import { Icon, Logo, Rings, type RingDays } from "../components/ui";
import { MINUS } from "../format";
import { go } from "../router";
import { useStore } from "../store";
import "../landing.css";

/** The design's inline styles, kept verbatim as strings so the page stays a faithful port. */
function css(s: string): CSSProperties {
  const o: Record<string, string> = {};
  for (const part of s.split(";")) {
    const i = part.indexOf(":");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    o[k.startsWith("--") ? k : k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v;
  }
  return o as CSSProperties;
}

const H2 = "margin:0;font-size:clamp(32px,4vw,44px);line-height:1.05;font-weight:500;letter-spacing:-.035em;color:var(--ink)";
const EXAMPLE: RingDays = {
  allocation: ["ok", "ok", "ok", "breach", "breach", "breach", "breach"],
  exposure: ["ok", "ok", "ok", "ok", "ok", "breach", "breach"],
  exitReady: ["ok", "ok", "ok", "ok", "breach", "breach", "breach"],
};
const ATTR = "https://www.coingecko.com/en/api/?utm_source=phron&utm_medium=referral";

function jump(id: string) {
  return (e: React.MouseEvent) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }); };
}

const Check = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4.5 10.5 3.5 3.5 7.5-8" /></svg>
);
const Clock = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 1.5" /></svg>
);

const MARQUEE: { icon: ReactNode; text: ReactNode }[] = [
  { icon: Icon.eye(), text: "Read-only, no signing" },
  { icon: <Check />, text: <>Balances, trades and holders: <a href={ATTR} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3, textDecorationColor: "var(--line2)" }}>Powered by CoinGecko API</a></> },
  { icon: Icon.timeline(), text: "Rules checked every day" },
  { icon: Icon.shield(), text: "Exit quotes from Jupiter" },
  { icon: Icon.lock(), text: "Your keys stay in your wallet" },
  { icon: <Clock />, text: "One review a week" },
];

function Bar({ label, w, value, left, color }: { label: string; w: number; value: string; left: boolean; color: string }) {
  return (
    <div style={css("display:flex;align-items:center;gap:12px;height:40px")}>
      <span className="rt" style={css("width:48px;font-weight:400")}>{label}</span>
      <div style={css("position:relative;flex:1;height:8px")}>
        <span style={css("position:absolute;left:50%;top:-4px;width:1px;height:16px;background:var(--line2)")} />
        <div className="gr" style={{ position: "absolute", top: 0, height: 8, width: w, background: left ? "#15B042" : "#333333", ...(left ? { left: "50%", borderRadius: "0 4px 4px 0", transformOrigin: "left center" } : { right: "50%", borderRadius: "4px 0 0 4px", transformOrigin: "right center" }) }} />
      </div>
      <span className="num rt" style={{ width: 48, textAlign: "right", color: left ? "#0E7A2F" : "#111" }}>{value}</span>
    </div>
  );
}

function Cost({ size, w, pct, dark }: { size: string; w: string; pct: string; dark?: boolean }) {
  return (
    <div style={css("display:flex;align-items:center;gap:12px;height:36px")}>
      <span className="num rt" style={css("width:44px;font-weight:400")}>{size}</span>
      <div className="track grow1"><div className="fill gr" style={{ width: w, background: dark ? "#111" : "#0070E0", animationDelay: "150ms" }} /></div>
      <span className="num rt" style={css("width:40px;text-align:right")}>{pct}</span>
    </div>
  );
}

const Limit = ({ name, value }: { name: string; value: string }) => (
  <>
    <div className="row" style={css("min-height:44px;padding:6px 0")}><span className="grow1 rt" style={css("font-weight:400;color:var(--ink2)")}>{name}</span><span className="num rt">{value}</span><span className="mini-sw" /></div>
  </>
);

export default function Landing() {
  const { open, sample, address } = useStore();
  const trySample = () => (sample ? open(sample) : go("/connect"));
  const primary = () => go(address ? "/today" : "/connect");
  return (
    <div id="landing" style={css("width:100%;background:#fff;color:var(--ink2)")}>
      <header className="wrap">
        <div className="ln">
          <div className="brand"><Logo />Phron</div>
          <nav aria-label="Page"><a href="#/" onClick={jump("how")}>How it works</a><a href="#/" onClick={jump("limits")}>What it leaves out</a><a href="#/" onClick={jump("faq")}>Questions</a></nav>
          <div style={css("margin-left:auto;display:flex;align-items:center;gap:8px")}>
            <button className="btn btn-ghost btn-sm2 auto" onClick={trySample}>Sample wallet</button>
            <button className="btn btn-inv btn-sm2 auto" onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
          </div>
        </div>
      </header>

      <section className="wrap" style={css("padding-top:56px;padding-bottom:80px")}>
        <div style={css("display:flex;flex-wrap:wrap;align-items:center;gap:56px 64px")}>
          <div style={css("flex:1 1 440px;min-width:0;max-width:600px")}>
            <div className="in" style={css("--i:0;display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border-radius:999px;box-shadow:var(--ring);font-size:13px;font-weight:500;color:var(--ink)")}><span className="dot" />A weekly check-up for Solana wallets</div>
            <h1 className="in" style={css("--i:1;margin:20px 0 0;font-size:clamp(34px,4.3vw,54px);line-height:1.04;font-weight:500;letter-spacing:-.04em;color:var(--ink)")}>
              <span className="ln-line"><span style={css("--l:0")}>Did your wallet</span></span>
              <span className="ln-line"><span style={css("--l:1")}>keep to your own rules</span></span>
              <span className="ln-line"><span style={css("--l:2")}>this week?</span></span>
              <span className="ln-line"><span style={css("--l:3")}><span className="dim">Phron counts the days.</span></span></span>
            </h1>
            <p className="in" style={css("--i:2;margin:24px 0 0;max-width:480px;font-size:18px;line-height:28px;color:var(--sub)")}>Paste a Solana address. Set limits for size, cash and exit cost. Phron checks every day and sends one calm review a week.</p>
            <div className="in" style={css("--i:3;display:flex;flex-wrap:wrap;gap:10px;margin-top:32px")}>
              <button className="btn btn-primary btn-lg auto" onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
              <button className="btn btn-secondary btn-lg auto" onClick={trySample}>Try a sample wallet</button>
            </div>
            <div className="in" style={css("--i:4;display:flex;align-items:center;gap:8px;margin-top:20px;font-size:14px;color:var(--sub)")}><span style={css("display:flex;color:var(--ink)")}>{Icon.lock()}</span>Read-only. Phron never asks you to sign or move anything.</div>
          </div>

          <div style={css("flex:1 1 420px;min-width:0;max-width:560px;margin:0 auto")}>
            <div style={css("padding:24px;border-radius:32px;background:var(--surface2)")}>
              <div className="card in hov" style={css("--i:3;border-radius:20px;padding:20px")}>
                <div style={css("display:flex;align-items:center;justify-content:space-between")}><span className="rt">Today</span><span className="badge b-mute">Illustration</span></div>
                <div style={css("margin-top:12px;font-size:24px;line-height:28px;font-weight:500;letter-spacing:-.03em;color:var(--ink)")}>12 of 21 rule-days kept. <span className="dim">9 slipped since Thursday.</span></div>
                <div style={css("display:flex;flex-wrap:wrap;align-items:center;gap:16px 24px;margin-top:16px")}>
                  <Rings days={EXAMPLE} labelTs={[]} size={168} />
                  <div style={css("flex:1 1 140px;display:flex;flex-direction:column;gap:12px")}>
                    {[["#0070E0", "Allocation", "3 of 7 days"], ["#111", "Exposure", "5 of 7 days"], ["#86B9F2", "Exit-ready", "4 of 7 days"]].map(([c, n, d]) => (
                      <div key={n} style={css("display:flex;gap:10px")}><span style={{ flex: "none", width: 8, height: 8, marginTop: 6, borderRadius: "50%", background: c }} /><div><div className="rt">{n}</div><div className="rs num">{d}</div></div></div>
                    ))}
                  </div>
                </div>
                <div className="panel" style={css("margin-top:16px")}>
                  <div className="row" style={css("min-height:52px")}><div className="grow1"><div className="rt">BONK is 38% of your wallet</div><div className="rs">Limit 20%, over since Thu</div></div><span className="badge b-bad">Allocation</span></div>
                  <div className="row" style={css("min-height:52px")}><div className="grow1"><div className="rt">BONK exit cost is 5.3%</div><div className="rs">Limit 5%, over since Fri</div></div><span className="badge b-warn">Exit-ready</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section style={css("padding-bottom:96px")}>
        <div className="mq" aria-label="Where Phron's data comes from">
          <div className="mq__track">
            {[0, 1].map((k) => (
              <div className="mq__set" key={k} aria-hidden={k === 1 ? true : undefined}>
                {MARQUEE.map((m, i) => <span className="mq__item" key={i}>{m.icon}{m.text}</span>)}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap" style={css("padding-bottom:112px")}>
        <h2 style={css(H2 + ";max-width:720px")}>A review you can check line by line. <span className="dim">Every figure comes from your wallet's own trades and balances.</span></h2>
        <div style={css("margin-top:48px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:16px")}>
          <div className="tile hov rv">
            <div><h3 className="h3">Write the limits once. <span className="dim">Phron counts every day against them.</span></h3></div>
            <div className="inner" style={css("margin-top:auto")}>
              <Limit name="Largest single token" value="20% max" /><div style={css("border-top:1px solid var(--line)")} />
              <Limit name="USDC buffer" value="5% min" /><div style={css("border-top:1px solid var(--line)")} />
              <Limit name="Top-10 holders" value="50% max" /><div style={css("border-top:1px solid var(--line)")} />
              <Limit name="Exit cost" value="5% max" />
            </div>
          </div>
          <div className="tile hov rv">
            <div><h3 className="h3">One review a week that adds up. <span className="dim">Start, deposits and holdings reach today's total.</span></h3></div>
            <div className="inner" style={css("margin-top:auto")}>
              <div style={css("display:flex;align-items:baseline;justify-content:space-between")}><span className="lbl sub" style={css("font-weight:400")}>Worth now</span><span className="num" style={css("font-size:28px;line-height:32px;font-weight:500;letter-spacing:-.03em;color:var(--ink)")}>$1,284</span></div>
              <div style={css("margin-top:8px")}>
                <Bar label="BONK" w={80} value={`${MINUS}$41`} left={false} color="#333" />
                <Bar label="SOL" w={43} value={`${MINUS}$22`} left={false} color="#333" />
                <Bar label="WIF" w={35} value="+$18" left color="#15B042" />
              </div>
            </div>
          </div>
          <div className="tile hov rv">
            <div><h3 className="h3">Know what selling costs before you need to. <span className="dim">Quotes at the size you would sell.</span></h3></div>
            <div className="inner" style={css("margin-top:auto")} role="group" aria-label="Estimated cost by sell size">
              <Cost size="$50" w="5%" pct="0.3%" /><Cost size="$100" w="12%" pct="0.7%" /><Cost size="$250" w="40%" pct="2.4%" /><Cost size="$488" w="88%" pct="5.3%" dark />
            </div>
          </div>
          <div className="tile hov rv">
            <div><h3 className="h3">See how you did against doing nothing. <span className="dim">Labelled as hindsight, not advice.</span></h3></div>
            <div className="inner" style={css("margin-top:auto")}>
              {[["If you had changed nothing", `${MINUS}$44`, "#111", 400], ["Your trades, before costs", "+$11", "#0E7A2F", 400], ["Swap costs", `${MINUS}$5`, "#111", 400], ["Net result", `${MINUS}$38`, "#111", 500]].map(([k, v, c, w]) => (
                <div key={k as string} className="row" style={css("min-height:44px")}><span className="grow1 rt" style={{ fontWeight: w as number, color: "var(--ink2)" }}>{k}</span><span className="num rt" style={{ color: c as string, fontWeight: 500 }}>{v}</span></div>
              ))}
            </div>
          </div>
        </div>
        <p className="cap" style={css("margin:16px 0 0")}>The figures above are an illustration of each screen, not a real wallet.</p>
      </section>

      <section id="how" className="wrap" style={css("padding-bottom:112px")}>
        <h2 style={css(H2 + ";max-width:640px")}>Three steps, then Mondays take care of themselves.</h2>
        <div style={css("margin-top:48px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:32px")}>
          {[["1", "Paste your address", "Phron reads public balances, trades and prices. You do not sign anything."], ["2", "Pick your limits", "Start from Careful, Balanced or Bold, then change any number."], ["3", "Read your review", "Rings each day, a review each week, and one alert a day at most."]].map(([n, t, d]) => (
            <div key={n} className="dr rv" style={css("display:flex;flex-direction:column;gap:12px;padding-top:20px;border-top:1px solid var(--line2)")}>
              <span className="num" style={css("font-size:13px;font-weight:500;color:var(--sub)")}>{n}</span>
              <div style={css("font-size:20px;line-height:24px;font-weight:500;letter-spacing:-.02em;color:var(--ink)")}>{t}</div>
              <div style={css("max-width:340px;font-size:15px;line-height:24px;color:var(--sub)")}>{d}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="limits" className="wrap" style={css("padding-bottom:112px")}>
        <div style={css("display:flex;flex-wrap:wrap;gap:40px 80px")}>
          <div style={css("flex:1 1 320px;min-width:0")}><h2 style={css(H2 + ";max-width:440px")}>Phron stays out of your decisions.</h2></div>
          <div style={css("flex:1 1 420px;min-width:0;max-width:640px")}>
            {[["No trade tips", "It shows what a fix would cost. Whether to make it is your call."], ["No safety ratings", "It reports facts such as pool age, holder spread and mint authority, not a score."], ["No leverage or automation", "Nothing trades for you, and nothing is borrowed."], ["No custody", "Your keys stay in your wallet. Phron only reads public data."]].map(([t, d]) => (
              <div key={t} className="rv" style={css("display:flex;flex-direction:column;gap:6px;padding:20px 0;border-top:1px solid var(--line)")}><div className="rt" style={css("font-size:17px;line-height:24px")}>{t}</div><div style={css("font-size:15px;line-height:24px;color:var(--sub)")}>{d}</div></div>
            ))}
          </div>
        </div>
      </section>

      <section id="faq" className="wrap" style={css("padding-bottom:112px")}>
        <div style={css("display:flex;flex-wrap:wrap;gap:40px 80px")}>
          <div style={css("flex:1 1 320px;min-width:0")}><h2 style={css(H2 + ";max-width:440px")}>Questions <span className="dim">people ask first.</span></h2></div>
          <div className="faq" style={css("flex:1 1 420px;min-width:0;max-width:720px")}>
            <details open><summary>Does Phron need my private key?</summary><p>No. It reads your public address. If you choose to act on an option, the swap is approved inside your own wallet.</p></details>
            <details><summary>Where do the numbers come from?</summary><p>Balances, trades, prices and holder data come from the <a href={ATTR} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>CoinGecko API</a>. Exit quotes come from Jupiter. Phron does the arithmetic, and the written summary only describes numbers it has already calculated.</p></details>
            <details><summary>What about days before I connected?</summary><p>Phron rebuilds earlier days from your transfers and trades where it can. Days it cannot check stay grey and are left out of the count, so a new wallet is never marked as broken by guesswork.</p></details>
            <details><summary>Will it tell me what to buy or sell?</summary><p>No. It tells you whether you kept to your own limits and what changing course would cost. It is not financial advice.</p></details>
          </div>
        </div>
      </section>

      <section className="wrap" style={css("padding-bottom:96px")}>
        <div style={css("display:flex;flex-wrap:wrap;align-items:center;gap:32px 64px;padding:56px;border-radius:32px;background:#111;color:#fff")}>
          <h2 style={css("flex:1 1 320px;margin:0;font-size:clamp(32px,4vw,48px);line-height:1.05;font-weight:500;letter-spacing:-.04em;color:#fff")}>Check your first week. <span style={css("color:#A3A3A3")}>It takes one address.</span></h2>
          <div style={css("flex:1 1 280px;max-width:420px;display:flex;flex-direction:column;gap:20px")}>
            <p style={css("margin:0;font-size:16px;line-height:24px;color:#C9C9C9")}>See your rings, your review and what each fix would cost. Nothing moves unless you approve it.</p>
            <div style={css("display:flex;flex-wrap:wrap;gap:10px")}>
              <button className="btn btn-lg auto" style={css("background:#fff;color:#111")} onClick={primary}>{address ? "Open my check-up" : "Check your wallet"}</button>
              <button className="btn btn-lg auto" style={css("background:transparent;color:#fff;box-shadow:inset 0 0 0 1px rgb(255 255 255 / .35)")} onClick={trySample}>Try a sample wallet</button>
            </div>
          </div>
        </div>
      </section>

      <footer className="wrap" style={css("padding-top:8px;padding-bottom:40px")}>
        <div style={css("display:flex;flex-wrap:wrap;gap:40px 80px;padding-bottom:40px")}>
          <div style={css("flex:1 1 280px;max-width:360px")}><div className="brand"><Logo />Phron</div><p style={css("margin:12px 0 0;font-size:14px;line-height:22px;color:var(--sub)")}>A weekly check of your Solana wallet against your own rules.</p></div>
          <div style={css("display:flex;flex-wrap:wrap;gap:32px 64px")}>
            <div style={css("min-width:140px")}><div className="rt" style={css("margin-bottom:8px")}>Product</div><a className="flink" href="#/connect">Connect a wallet</a><a className="flink" href="https://github.com/Emmythefirst/Phron" target="_blank" rel="noopener noreferrer">Source on GitHub</a></div>
            <div style={css("min-width:140px")}><div className="rt" style={css("margin-bottom:8px")}>On this page</div><a className="flink" href="#/" onClick={jump("how")}>How it works</a><a className="flink" href="#/" onClick={jump("limits")}>What it leaves out</a><a className="flink" href="#/" onClick={jump("faq")}>Questions</a></div>
          </div>
        </div>
        <div style={css("display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 24px;padding-top:20px;border-top:1px solid var(--line);font-size:13px;line-height:18px;color:var(--sub)")}>
          <span>© 2026 Phron. Not financial advice.</span>
          <span><a href={ATTR} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Powered by CoinGecko API</a>. Swap quotes from <a href="https://jup.ag" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>Jupiter</a>.</span>
        </div>
      </footer>
    </div>
  );
}
