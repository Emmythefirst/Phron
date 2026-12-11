import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A bottom sheet for quick looks that should not cost a page navigation.
 * Drag the handle down (or flick it) to close, press Escape, or tap outside. Focus moves in and returns on close,
 * Tab stays inside, and the page behind does not scroll. It stays mounted briefly after closing so the exit can play.
 */
export function Sheet({ open, onClose, title, children, closeLabel = "Close" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; closeLabel?: string }) {
  const [mounted, setMounted] = useState(open);
  const [on, setOn] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const drag = useRef<{ y: number; t: number; id: number } | null>(null);

  useEffect(() => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
      setMounted(true);
      let b = 0;
      const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => { setOn(true); panel.current?.focus(); }); });
      document.body.style.overflow = "hidden";
      return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); };
    }
    setOn(false);
    document.body.style.overflow = "";
    opener.current?.focus?.();
    const t = window.setTimeout(() => setMounted(false), 240);
    return () => window.clearTimeout(t);
  }, [open]);
  useEffect(() => () => { document.body.style.overflow = ""; }, []);
  // Focus moves into the sheet once it is on screen, and Escape works wherever focus happens to be.
  useEffect(() => { if (on) panel.current?.focus(); }, [on]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, onClose]);

  if (!mounted) return null;

  const key = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const f = panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])');
    if (!f || f.length === 0) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const down = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, t: performance.now(), id: e.pointerId };
    if (panel.current) panel.current.style.transition = "none";
  };
  const move = (e: PointerEvent) => {
    const d = drag.current; if (!d || !panel.current) return;
    panel.current.style.translate = `-50% ${Math.max(0, e.clientY - d.y)}px`;
  };
  const up = (e: PointerEvent) => {
    const d = drag.current; drag.current = null;
    if (!d || !panel.current) return;
    const dy = Math.max(0, e.clientY - d.y);
    const v = dy / Math.max(1, performance.now() - d.t); // px per ms: a quick flick closes it even if it did not travel far
    panel.current.style.transition = "";
    panel.current.style.translate = "";
    if (dy > 120 || (dy > 24 && v > 0.11)) onClose();
  };

  return createPortal(
    <>
      <div className={on ? "sheet-bd on" : "sheet-bd"} onClick={onClose} aria-hidden="true" />
      <div ref={panel} className={on ? "sheet on" : "sheet"} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={key}>
        <div className="sheet-grip" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><i /></div>
        <div className="sheet-head">
          <h2 className="sec">{title}</h2>
          <button className="linkbtn rt" style={{ minHeight: 44, minWidth: 44 }} onClick={onClose}>{closeLabel}</button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </>,
    document.body,
  );
}
