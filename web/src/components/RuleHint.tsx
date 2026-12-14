import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const WAIT = 1000;

/**
 * Rest the pointer on a rule, or tab to it, and after a second a short card says why the rule exists. It is drawn
 * over the page so the list around it cannot clip it, and goes when the pointer leaves, on scroll or on Escape.
 */
export function RuleHint({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [at, setAt] = useState<{ left: number; top: number; above: boolean } | null>(null);

  const hide = () => { window.clearTimeout(timer.current); setAt(null); };
  const wait = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const above = window.innerHeight - r.bottom < 150;
      setAt({ left: Math.max(12, Math.min(r.left + 16, window.innerWidth - 332)), top: above ? r.top - 6 : r.bottom + 6, above });
    }, WAIT);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!at) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") hide(); };
    window.addEventListener("scroll", hide, true);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("scroll", hide, true); window.removeEventListener("keydown", esc); };
  }, [at]);

  return (
    <div
      ref={box} aria-describedby={at ? id : undefined}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") wait(); }} onPointerLeave={hide}
      onFocus={(e) => { if ((e.target as HTMLElement).matches(":focus-visible")) wait(); }} onBlur={hide}
    >
      {children}
      {at && createPortal(
        <div id={id} role="tooltip" className={at.above ? "rulehint above" : "rulehint"} style={{ left: at.left, top: at.top }}>
          <b>{title}</b>
          <p>{text}</p>
        </div>,
        document.body,
      )}
    </div>
  );
}
