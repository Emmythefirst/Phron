import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Token } from "./ui";
import { useTheme } from "../hooks";
import { go } from "../router";
import { useStore } from "../store";
import { priced } from "../copy";
import { pct, usd } from "../format";

interface Item { id: string; group: "Go to" | "Tokens" | "Do"; label: string; hint?: string; words: string; run: () => void; icon?: { symbol: string | null; kind: string; src?: string | null } }

/**
 * Search everything from the keyboard: screens, the tokens in this wallet, a few actions.
 * No animation on purpose: it is opened from the keyboard, often, and should simply be there.
 */
export function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { review, startTour } = useStore();
  const theme = useTheme();
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    setQ(""); setAt(0);
    input.current?.focus();
    return () => opener.current?.focus?.();
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const page = (label: string, to: string, words = ""): Item => ({ id: to, group: "Go to", label, words: `${label} ${words}`, run: () => go(to) });
    return [
      page("Overview", "/home", "home rings week"),
      page("Portfolio", "/portfolio", "holdings value"),
      page("Insights", "/insights", "history calendar"),
      page("Rules", "/rules", "limits"),
      page("Weekly review", "/digest", "digest summary"),
      page("Email and alerts", "/email"),
      page("You", "/you", "settings wallet data"),
      ...(review ? priced(review).sort((a, b) => b.paperUsd - a.paperUsd).map((h): Item => ({
        id: h.token, group: "Tokens", label: h.symbol ?? "Unknown token", hint: `${pct(h.sharePct)}, ${usd(h.paperUsd)}`,
        words: `${h.symbol ?? ""} ${h.token}`, run: () => go(`/token/${h.token}`), icon: { symbol: h.symbol, kind: h.kind, src: h.imageUrl },
      })) : []),
      { id: "theme", group: "Do", label: theme.resolved === "dark" ? "Switch to the light theme" : "Switch to the dark theme", words: "theme light dark appearance", run: () => theme.set(theme.resolved === "dark" ? "light" : "dark") },
      { id: "add", group: "Do", label: "Add another wallet", words: "connect wallet address", run: () => go("/connect") },
      { id: "tour", group: "Do", label: "Replay the tour", words: "help onboarding", run: () => { startTour(); go("/home"); } },
    ];
  }, [review, theme, startTour]);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = items.filter((i) => words.every((w) => i.words.toLowerCase().includes(w)));
  // with nothing typed, keep the token list short
  const shown = words.length ? found : found.filter((i) => i.group !== "Tokens").concat(found.filter((i) => i.group === "Tokens").slice(0, 4)).sort((a, b) => ["Go to", "Tokens", "Do"].indexOf(a.group) - ["Go to", "Tokens", "Do"].indexOf(b.group));
  const cur = Math.min(at, Math.max(0, shown.length - 1));

  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [cur, q]);

  if (!open) return null;
  const run = (i: Item) => { onClose(); i.run(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(shown.length - 1, cur + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, cur - 1)); }
    else if (e.key === "Enter" && shown[cur]) { e.preventDefault(); run(shown[cur]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "Tab") e.preventDefault(); // focus stays in the box; the arrows move through the list
  };

  let group = "";
  return createPortal(
    <div className="cmd-bd" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmd" role="dialog" aria-modal="true" aria-label="Search">
        <input ref={input} className="cmd-input" value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={key}
          placeholder="Search screens, tokens and actions" role="combobox" aria-expanded="true" aria-controls="cmd-list"
          aria-activedescendant={shown[cur] ? `cmd-${shown[cur].id}` : undefined} autoComplete="off" spellCheck={false} />
        <div className="cmd-list" id="cmd-list" role="listbox" ref={list}>
          {shown.map((i, n) => {
            const head = i.group !== group ? (group = i.group) : null;
            return (
              <div key={i.id}>
                {head && <div className="cmd-group">{head}</div>}
                <button type="button" id={`cmd-${i.id}`} role="option" aria-selected={n === cur} tabIndex={-1} className={n === cur ? "cmd-item on" : "cmd-item"} onMouseMove={() => setAt(n)} onClick={() => run(i)}>
                  {i.icon && <Token symbol={i.icon.symbol} kind={i.icon.kind} src={i.icon.src} size={22} />}
                  <span className="grow1">{i.label}</span>
                  {i.hint && <span className="rs num">{i.hint}</span>}
                </button>
              </div>
            );
          })}
          {shown.length === 0 && <div className="cmd-none">Nothing matches “{q}”.</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
