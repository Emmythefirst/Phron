import { ringDays } from "./components/ui";
import { RING_HEX } from "./format";
import { activeRings, dayLabelTs, streaks, weekCompare } from "./metrics";
import { dateLabel, weekday } from "./format";
import type { Review } from "./types";

const W = 1200, H = 630;
const INK = "#111111", SUB = "#6B6B6B";

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/**
 * The week as a picture: rule-days kept, the clean streak and the rings. Adherence only. It never includes a balance,
 * a token or the wallet address, so it is safe to post.
 */
export async function renderWeekCard(r: Review): Promise<Blob> {
  try { await document.fonts.load("500 76px Inter"); await document.fonts.load("400 30px Inter"); await document.fonts.ready; } catch { /* fall back to the system font */ }
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const font = (w: number, px: number) => `${w} ${px}px Inter, system-ui, -apple-system, sans-serif`;

  c.fillStyle = "#F6F6F4"; c.fillRect(0, 0, W, H);
  c.fillStyle = "#FFFFFF"; roundRect(c, 40, 40, W - 80, H - 80, 36); c.fill();

  const end = r.dayTs.length - 1;
  const w = weekCompare(r, end);
  const st = streaks(r, end);
  const last = dayLabelTs(r, end);

  // left: the numbers
  c.fillStyle = SUB; c.font = font(400, 30); c.textBaseline = "alphabetic";
  c.fillText(`The week to ${weekday(last)}, ${dateLabel(last)}`, 100, 150);
  c.fillStyle = INK; c.font = font(500, 112);
  c.fillText(String(w.kept), 100, 290);
  const kw = c.measureText(String(w.kept)).width;
  c.fillStyle = SUB; c.font = font(400, 48);
  c.fillText(`of ${w.known}`, 100 + kw + 18, 290);
  c.fillStyle = INK; c.font = font(500, 40);
  c.fillText("rule-days kept", 100, 350);

  c.fillStyle = SUB; c.font = font(400, 30);
  const diff = w.prev ? w.kept - w.prev.kept : null;
  c.fillText(diff == null ? "Phron is counting your first week" : diff > 0 ? `Up ${diff} on the week before` : diff < 0 ? `Down ${-diff} on the week before` : "Same as the week before", 100, 410);
  c.fillText(st.current > 0 ? `${st.current} clean ${st.current === 1 ? "day" : "days"} in a row` : st.best > 0 ? `Best run: ${st.best} clean ${st.best === 1 ? "day" : "days"}` : "No clean day yet, and that is fine to say", 100, 452);

  // right: the rings, one segment per day
  const days = ringDays(r, end);
  const rings = activeRings(r);
  const cx = 925, cy = 315, step = 44, stroke = 28;
  const top = 212;
  rings.forEach((ring, ri) => {
    const radius = top - ri * step;
    days[ring].forEach((s, i) => {
      const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / 7 + 0.06;
      const a1 = a0 + (2 * Math.PI) / 7 - 0.2;
      c.beginPath(); c.arc(cx, cy, radius, a0, a1);
      c.lineCap = "round";
      c.lineWidth = s === "unknown" ? 8 : stroke;
      c.strokeStyle = s === "ok" ? RING_HEX[ring] : s === "breach" ? "#FFD3CE" : "#D9D9DD";
      c.stroke();
    });
  });

  // footer
  c.fillStyle = INK; roundRect(c, 100, 520, 44, 44, 12); c.fill();
  c.fillStyle = "#FFFFFF"; c.font = font(600, 30); c.textAlign = "center"; c.fillText("P", 122, 554); c.textAlign = "left";
  c.fillStyle = INK; c.font = font(500, 32); c.fillText("Phron", 160, 552);
  c.fillStyle = SUB; c.font = font(400, 26); c.fillText("A weekly check of your own rules", 270, 552);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not draw the card."))), "image/png"));
}

/** Share the card with the phone's share sheet, or download it where there is none. */
export async function shareWeek(r: Review): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = await renderWeekCard(r);
  const file = new File([blob], "phron-week.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "My Phron week" }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "phron-week.png";
  a.click();
  URL.revokeObjectURL(a.href);
  return "downloaded";
}
