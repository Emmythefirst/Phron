import { useEffect, useRef, useState, type ReactNode } from "react";
import { spreadTheme, useCardTilt, useGlide } from "../appMotion";
import { Avatar, Chevron, Icon, Logo, ringDays } from "./ui";
import { CommandMenu } from "./CommandMenu";
import { RING_COLOR, RING_NAME, ago, short } from "../format";
import { useTheme } from "../hooks";
import { activeRings } from "../metrics";
import { useStore } from "../store";
import type { Route } from "../router";

const NAV: { to: string; label: string; icon: () => ReactNode; names: Route["name"][] }[][] = [
  [
    { to: "/home", label: "Overview", icon: Icon.home, names: ["home", "options"] },
    { to: "/portfolio", label: "Portfolio", icon: Icon.holdings, names: ["portfolio", "token"] },
    { to: "/insights", label: "Insights", icon: Icon.insights, names: ["insights"] },
    { to: "/rules", label: "Rules", icon: Icon.rules, names: ["rules", "rule"] },
  ],
  [
    { to: "/digest", label: "Weekly review", icon: Icon.timeline, names: ["digest"] },
    { to: "/email", label: "Email and alerts", icon: Icon.mail, names: ["email"] },
  ],
];

const TITLE: Partial<Record<Route["name"], string>> = {
  home: "Overview", portfolio: "Portfolio", token: "Token", options: "Options", insights: "Insights",
  rules: "Rules", rule: "Rule", you: "You", email: "Email and alerts", digest: "Weekly review",
};

/**
 * The desktop frame: a quiet sidebar and one content panel. Below 900px the sidebar is hidden by CSS and the
 * bottom tab bar takes over, so this renders the same content on both.
 */
export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const { address, review, nicks } = useStore();
  const theme = useTheme();
  const [cmd, setCmd] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useCardTilt();
  useGlide(nav, pill, route.name);

  // Cmd/Ctrl+K anywhere, or "/" when not typing, opens search
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest("input,textarea,select,[contenteditable]");
      if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setCmd(true);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  const name = address ? nicks[address] ?? short(address) : "";
  const days = review ? ringDays(review) : null;
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <div className="shell">
      <aside className="side" aria-label="Sidebar">
        <a className="side-brand" href="#/" aria-label="Phron, back to the home page"><Logo size={20} />Phron</a>
        {address && (
          <a className={route.name === "you" ? "side-wallet on" : "side-wallet"} href="#/you" aria-current={route.name === "you" ? "page" : undefined} title="Your wallets and settings">
            <Avatar address={address} label={nicks[address]} size={28} />
            <span className="grow1"><b>{name}</b><small className="mono">{short(address)}</small></span>
            <Chevron />
          </a>
        )}
        <button type="button" className="side-search" onClick={() => setCmd(true)}>
          <span>Search</span><kbd>{mac ? "⌘ K" : "Ctrl K"}</kbd>
        </button>

        <nav aria-label="Main" ref={nav}>
          <span ref={pill} className="side-pill" aria-hidden="true" />
          {NAV.map((group, g) => (
            <div key={g} className="side-group">
              {group.map((n) => {
                const on = n.names.includes(route.name);
                return (
                  <a key={n.to} href={`#${n.to}`} className={on ? "side-link on" : "side-link"} aria-current={on ? "page" : undefined}>
                    {n.icon()}<span>{n.label}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>

        {review && days && (
          <div className="side-week">
            <div className="side-label">This week</div>
            {activeRings(review).map((k) => {
              const known = days[k].filter((d) => d !== "unknown").length;
              const kept = days[k].filter((d) => d === "ok").length;
              return (
                <a key={k} className="side-ring" href="#/home">
                  <i style={{ background: RING_COLOR[k] }} />
                  <span className="grow1">{RING_NAME[k]}</span>
                  <span className="num">{known ? `${kept}/${known}` : "n/a"}</span>
                </a>
              );
            })}
          </div>
        )}

        <button type="button" className="side-theme" onClick={(e) => spreadTheme(e, theme.resolved === "dark" ? "light" : "dark", theme.set)}
          aria-label={theme.resolved === "dark" ? "Switch to the light theme" : "Switch to the dark theme"} title={theme.resolved === "dark" ? "Light theme" : "Dark theme"}>
          {theme.resolved === "dark" ? Icon.sun() : Icon.moon()}
        </button>
      </aside>

      <div className="panelwrap">
        <header className="crumbs">
          <span className="crumb-w">{name || "Phron"}</span>
          <span aria-hidden="true">/</span>
          <b>{TITLE[route.name] ?? "Phron"}</b>
          {review && <span className="crumb-r">Updated {ago(review.generatedAt)}</span>}
        </header>
        <div className="app">{children}</div>
      </div>

      <CommandMenu open={cmd} onClose={() => setCmd(false)} />
    </div>
  );
}
