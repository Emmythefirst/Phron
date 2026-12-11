import { MODES, currentMode } from "./worstCase";

/** Dev-only. Plain on purpose: it is chrome around the design under test, not part of it. */
/**
 * Hidden by default, even on the dev server. It appears when the URL carries ?data=... (a stress-data mode)
 * or after opening the app once with ?devtools=1 (remembered here; ?devtools=0 hides it again).
 */
function enabled(): boolean {
  const q = new URLSearchParams(window.location.search);
  try {
    if (q.get("devtools") === "1") localStorage.setItem("phron.devtools", "1");
    if (q.get("devtools") === "0") localStorage.removeItem("phron.devtools");
    return q.has("data") || localStorage.getItem("phron.devtools") === "1";
  } catch { return q.has("data"); }
}

export default function DataToggle() {
  const cur = currentMode();
  if (!enabled()) return null;
  const pick = (id: string) => {
    const u = new URL(window.location.href);
    if (id === "demo") u.searchParams.delete("data"); else u.searchParams.set("data", id);
    window.location.href = u.toString();
    window.location.reload();
  };
  return (
    <div role="group" aria-label="Data set" className="devdata" style={{ position: "fixed", left: "50%", translate: "-50% 0", zIndex: 100, display: "flex", gap: 2, padding: 3, borderRadius: 10, background: "#d9d9d9", font: "12px system-ui" }}>
      {MODES.map((m) => (
        <button key={m.id} onClick={() => pick(m.id)} aria-pressed={cur === m.id} style={{ border: 0, borderRadius: 8, padding: "5px 10px", font: "inherit", background: cur === m.id ? "#fff" : "transparent", color: "#111", cursor: "pointer" }}>{m.label}</button>
      ))}
    </div>
  );
}
