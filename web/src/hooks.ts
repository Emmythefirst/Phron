import { useCallback, useEffect, useState } from "react";

/** True while a media query matches, and updates when it changes. */
export function useMedia(q: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

export type ThemePref = "auto" | "light" | "dark";
const KEY = "phron.theme";

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "auto";
  } catch { return "auto"; }
}

/** Change the theme from anywhere (the choice is remembered on this device). */
export function setThemePref(p: ThemePref) {
  try { if (p === "auto") localStorage.removeItem(KEY); else localStorage.setItem(KEY, p); } catch { /* private mode */ }
  window.dispatchEvent(new Event("phron-theme"));
}

/**
 * The saved theme choice and what it resolves to right now. "Auto" follows the device.
 * The marketing page is always light; only the app itself changes.
 */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(readPref);
  const systemDark = useMedia("(prefers-color-scheme: dark)");
  useEffect(() => {
    const on = () => setPref(readPref());
    window.addEventListener("phron-theme", on);
    return () => window.removeEventListener("phron-theme", on);
  }, []);
  const resolved: "light" | "dark" = pref === "auto" ? (systemDark ? "dark" : "light") : pref;
  const set = useCallback((p: ThemePref) => setThemePref(p), []);
  return { pref, resolved, set };
}

/** Put the theme on <html> and keep the browser's own chrome in step with it. */
export function applyTheme(theme: "light" | "dark") {
  const root = document.documentElement;
  root.dataset.theme = theme;
  const bar = document.querySelector('meta[name="theme-color"]');
  if (bar) bar.setAttribute("content", theme === "dark" ? "#0E0E11" : "#ffffff");
}
