/** Motion for the app screens. Pointer effects only where there is a real pointer, and nothing for reduced motion. */
import { useEffect, useLayoutEffect, type MouseEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { still } from "./landingMotion";
import { applyTheme } from "./hooks";

const TILT = ".stats, .insight, .bring";

/** Cards lean a few degrees toward the pointer, like a poster you can tip. Larger cards lean less. */
export function useCardTilt() {
  useEffect(() => {
    if (still() || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let held: HTMLElement | null = null;
    const drop = () => { if (held) held.style.transform = ""; held = null; };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(TILT) ?? null;
      if (el !== held) drop();
      if (!el) return;
      held = el;
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width - 0.5, y = (e.clientY - b.top) / b.height - 0.5;
      const deg = Math.min(6, 2200 / b.width);
      el.style.transform = `perspective(1000px) rotateX(${(-y * deg).toFixed(2)}deg) rotateY(${(x * deg).toFixed(2)}deg) translateY(-3px)`;
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerleave", drop);
    return () => { drop(); document.removeEventListener("pointermove", move); document.removeEventListener("pointerleave", drop); };
  }, []);
}

/** One highlight that glides to the current item, so the eye is carried from where you were to where you are. */
export function useGlide(nav: RefObject<HTMLElement | null>, pill: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const place = () => {
      const on = nav.current?.querySelector<HTMLElement>(".side-link.on"), el = pill.current;
      if (!el) return;
      if (!on) { el.style.opacity = "0"; return; }
      el.style.opacity = "1";
      el.style.height = `${on.offsetHeight}px`;
      el.style.transform = `translateY(${on.offsetTop}px)`;
    };
    place();
    // The first measure can run before the app's styles are in, so measure again whenever a link changes size.
    const watch = new ResizeObserver(place);
    nav.current?.querySelectorAll(".side-link").forEach((l) => watch.observe(l));
    return () => watch.disconnect();
  }, [nav, pill, key]);
}

/** The new theme spreads out from the button that asked for it. Browsers without view transitions just switch. */
export function spreadTheme(e: MouseEvent<HTMLElement>, next: "light" | "dark", set: (t: "light" | "dark") => void) {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } };
  if (!doc.startViewTransition || still()) { set(next); return; }
  const b = e.currentTarget.getBoundingClientRect();
  const x = b.left + b.width / 2, y = b.top + b.height / 2;
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  doc.startViewTransition(() => flushSync(() => { set(next); applyTheme(next); })).ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
      { duration: 620, easing: "cubic-bezier(.22,1,.36,1)", pseudoElement: "::view-transition-new(root)" },
    );
  }).catch(() => {});
}
