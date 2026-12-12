/**
 * Motion for the landing page only. Everything moves with transform and opacity, follows the scroll or the pointer
 * directly, and is switched off for people who ask their device for reduced motion.
 */
import { useEffect, useRef, useState, type RefObject } from "react";

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));

/** Calls `fn` at most once a frame while the page scrolls or resizes, and once on mount. */
export function useScrollFrame(fn: () => void) {
  const cb = useRef(fn);
  cb.current = fn;
  useEffect(() => {
    let raf = 0;
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; cb.current(); }); };
    cb.current();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
}

export type HeaderState = "rest" | "hidden" | "float";

/** At the top the header sits in the page. Going down it leaves; going up it floats back in. */
export function useSmartHeader(header: RefObject<HTMLElement | null>): HeaderState {
  const [state, setState] = useState<HeaderState>("rest");
  const last = useRef(0);
  useScrollFrame(() => {
    const y = window.scrollY;
    const dy = y - last.current;
    if (y <= 8) { last.current = y; setState("rest"); return; }
    if (Math.abs(dy) < 6) return; // ignore jitter, and keep measuring from the same point
    last.current = y;
    if (dy < 0) setState("float");
    else if (y > 80 && !header.current?.contains(document.activeElement)) setState("hidden");
  });
  return state;
}

/**
 * Hover the rings and they turn toward the cursor while the three of them come apart in depth; move away and they
 * settle flat again. The values ease toward their target every frame, so a change of direction never jumps. At rest
 * there is no transform at all, which keeps the rings sharp.
 */
export function useOrbit(area: RefObject<HTMLElement | null>, depth = 54) {
  useEffect(() => {
    const host = area.current;
    const body = host?.firstElementChild as HTMLElement | null;
    if (!host || !body || still()) return;
    let px = 0, py = 0, on = 0, rx = 0, ry = 0, lift = 0, raf = 0;
    const frame = () => {
      const trx = -py * 52, tryy = px * 52;
      rx += (trx - rx) * 0.11; ry += (tryy - ry) * 0.11; lift += (on - lift) * 0.09;
      const moving = Math.abs(trx - rx) > 0.03 || Math.abs(tryy - ry) > 0.03 || Math.abs(on - lift) > 0.003;
      const flat = !on && Math.abs(rx) < 0.08 && Math.abs(ry) < 0.08 && lift < 0.005;
      body.style.transform = flat ? "" : `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(${(1 + lift * 0.03).toFixed(3)})`;
      const layers = Array.from(body.children) as HTMLElement[];
      layers.forEach((l, i) => { l.style.transform = flat ? "" : `translateZ(${((i - (layers.length - 1) / 2) * lift * depth).toFixed(1)}px)`; });
      raf = moving && !flat ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const move = (e: PointerEvent) => {
      const b = host.getBoundingClientRect();
      px = clamp((e.clientX - b.left) / b.width) - 0.5; py = clamp((e.clientY - b.top) / b.height) - 0.5;
      on = 1;
      wake();
    };
    const leave = () => { px = 0; py = 0; on = 0; wake(); };
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerdown", move);
    for (const t of ["pointerleave", "pointercancel", "pointerup"] as const) host.addEventListener(t, leave);
    return () => {
      cancelAnimationFrame(raf);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerdown", move);
      for (const t of ["pointerleave", "pointercancel", "pointerup"] as const) host.removeEventListener(t, leave);
    };
  }, [area, depth]);
}

/**
 * Each [data-reveal] plays every time it comes onto the screen. It is reset only once it has left the screen
 * completely, so it can never flicker at the edge. Without this hook running, everything is simply visible.
 */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || still() || !("IntersectionObserver" in window)) return;
    el.classList.add("motion");
    const enter = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("seen"); }), { rootMargin: "0px 0px -12% 0px" });
    const leave = new IntersectionObserver((entries) => entries.forEach((e) => { if (!e.isIntersecting) e.target.classList.remove("seen"); }), { rootMargin: "80px" });
    el.querySelectorAll("[data-reveal]").forEach((n) => { enter.observe(n); leave.observe(n); });
    return () => { enter.disconnect(); leave.disconnect(); el.classList.remove("motion"); };
  }, [root]);
}

/** Calls `away` when the element has left the screen, and `back` when it returns (not on the first showing). */
export function useReturn(ref: RefObject<HTMLElement | null>, on: { away?: () => void; back?: () => void }) {
  const cb = useRef(on);
  cb.current = on;
  useEffect(() => {
    const el = ref.current;
    if (!el || still() || !("IntersectionObserver" in window)) return;
    let gone = false;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting && !gone) { gone = true; cb.current.away?.(); }
      else if (e.isIntersecting && gone) { gone = false; cb.current.back?.(); }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}

/** The closing block lies back and stands up as it arrives. */
export function useStandUp(ref: RefObject<HTMLElement | null>) {
  useScrollFrame(() => {
    const el = ref.current;
    if (!el || still()) return;
    const top = el.parentElement!.getBoundingClientRect().top;
    const p = clamp((window.innerHeight - top) / (window.innerHeight * 0.55));
    const e = 1 - Math.pow(1 - p, 3);
    el.style.transform = p >= 1 ? "" : `perspective(1100px) rotateX(${((1 - e) * 22).toFixed(2)}deg) scale(${(0.92 + e * 0.08).toFixed(3)})`;
  });
}
