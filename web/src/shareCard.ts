import { lastSevenTs, ringDays } from "./components/ui";
import { RING_NAME, dateLabel } from "./format";
import { activeRings, streaks, weekCompare } from "./metrics";
import type { Review } from "./types";

const W = 1080, H = 1350;
/** Flat, loud colours, one job each. No gradients. */
const BLUE = "#0070E0", INK = "#111111", CREAM = "#F6F1E7", LIME = "#D7F550", CORAL = "#FF6F59";
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];
/** printed on the card, so someone who sees it can find the app */
const SITE = "phron-production.up.railway.app";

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
 * The week as a tall, loud card for posting: one huge number, then each ring day by day. Adherence only. It never
 * includes a balance, a token or the wallet address.
 */
export async function renderWeekCard(r: Review): Promise<Blob> {
  const sans = (w: number, px: number) => `${w} ${px}px Inter, system-ui, -apple-system, sans-serif`;
  const mono = (w: number, px: number) => `${w} ${px}px "Geist Mono", ui-monospace, Menlo, monospace`;
  try { await Promise.all([sans(400, 30), sans(500, 40), sans(600, 440), mono(500, 30)].map((f) => document.fonts.load(f))); await document.fonts.ready; } catch { /* fall back to the system font */ }
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  const text = (t: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = "left") => {
    c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(t, x, y);
    return c.measureText(t).width;
  };
  const block = (x: number, y: number, w: number, h: number, radius: number, color: string) => { c.fillStyle = color; roundRect(c, x, y, w, h, radius); c.fill(); };

  const end = r.dayTs.length - 1;
  const week = weekCompare(r, end);
  const run = streaks(r, end);
  const days = ringDays(r, end);
  const rings = activeRings(r);
  const ts = lastSevenTs(r, end);
  const X = 72;

  c.fillStyle = BLUE; c.fillRect(0, 0, W, H);
  // quarter circles in the corner, the app's rings blown up into shapes
  ([[500, LIME], [380, INK], [262, CORAL], [140, CREAM]] as const).forEach(([radius, color]) => {
    c.fillStyle = color; c.beginPath(); c.moveTo(W, 0); c.arc(W, 0, radius, Math.PI / 2, Math.PI); c.closePath(); c.fill();
  });

  block(X, 68, 60, 60, 16, INK);
  text("P", X + 30, 113, sans(600, 40), CREAM, "center");
  text("Phron", X + 80, 112, sans(600, 44), CREAM);
  text("My week", X, 214, sans(600, 62), CREAM);
  text(`${dateLabel(ts[0])} to ${dateLabel(ts[ts.length - 1])}`, X, 262, mono(500, 30), CREAM);

  const kw = text(String(week.kept), X - 18, 640, sans(600, 440), CREAM);
  text(`of ${week.known}`, X + kw + 14, 640, sans(500, 100), LIME);
  text("rule-days kept", X, 752, sans(600, 90), CREAM);
  const diff = week.prev ? week.kept - week.prev.kept : null;
  const against = diff == null ? "First week counted" : diff > 0 ? `Up ${diff} on the week before` : diff < 0 ? `Down ${-diff} on the week before` : "Same as the week before";
  text(run.current > 1 ? `${against}. ${run.current} clean days running.` : against, X, 818, sans(500, 36), LIME);

  // each ring, day by day
  block(40, 850, W - 80, 440, 44, CREAM);
  const cell = 64, gap = 14, left = 312;
  ts.forEach((t, i) => text(LETTER[new Date(t * 1000).getUTCDay()], left + i * (cell + gap) + cell / 2, 912, sans(500, 28), INK, "center"));
  const rowH = rings.length > 3 ? 72 : 92;
  rings.forEach((ring, ri) => {
    const y = (rings.length > 3 ? 926 : 934) + ri * rowH;
    text(RING_NAME[ring], X + 4, y + 43, sans(600, 34), INK);
    const known = days[ring].filter((d) => d !== "unknown").length;
    text(known ? `${days[ring].filter((d) => d === "ok").length}/${known}` : "-", W - 72, y + 44, mono(500, 32), INK, "right");
    days[ring].forEach((s, i) => {
      const x = left + i * (cell + gap);
      if (s === "unknown") {
        c.strokeStyle = "#BDB7AA"; c.lineWidth = 4; c.setLineDash([8, 8]); roundRect(c, x + 2, y + 2, cell - 4, cell - 4, 16); c.stroke(); c.setLineDash([]);
        return;
      }
      block(x, y, cell, cell, 18, s === "ok" ? INK : CORAL);
      // a tick or a cross, so it reads without colour
      c.strokeStyle = s === "ok" ? LIME : INK; c.lineWidth = 7; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath();
      if (s === "ok") { c.moveTo(x + 19, y + 34); c.lineTo(x + 28, y + 43); c.lineTo(x + 46, y + 23); }
      else { c.moveTo(x + 22, y + 22); c.lineTo(x + 42, y + 42); c.moveTo(x + 42, y + 22); c.lineTo(x + 22, y + 42); }
      c.stroke();
    });
  });
  text("Did your wallet keep to your own rules?", W / 2, 1262, sans(500, 30), INK, "center");
  // the address on the left; CoinGecko's credit on the right, since the rule-days come from its data
  text(SITE, X, 1330, mono(500, 28), CREAM);
  text("Powered by CoinGecko API", W - X, 1330, sans(500, 26), CREAM, "right");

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
