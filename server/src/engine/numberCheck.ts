// Post-check for LLM narration: every number in the text must exist in the input JSON.

const NUM = /-?\$?\d[\d,]*(?:\.\d+)?%?/g;

function harvest(value: unknown, out: number[]) {
  if (typeof value === "number" && Number.isFinite(value)) out.push(value);
  else if (typeof value === "string") {
    const n = Number(value);
    if (value.trim() !== "" && Number.isFinite(n)) out.push(n);
    // numbers embedded in text facts (dates, observation sentences) are part of the facts too
    for (const m of value.match(NUM) ?? []) {
      const v = Number(m.replace(/[$,%]/g, "").replace(/^-/, ""));
      if (Number.isFinite(v)) out.push(v);
    }
  } else if (Array.isArray(value)) value.forEach((v) => harvest(v, out));
  else if (value && typeof value === "object") Object.values(value).forEach((v) => harvest(v, out));
}

function decimals(s: string): number {
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
}

export interface NumberCheckResult {
  ok: boolean;
  unknown: string[];
}

/**
 * allowed: numbers always permitted (e.g. 7 for "7 days", 1..3 for list counts).
 * A text number matches an input number if they agree after rounding to the decimals shown,
 * comparing absolute values (the narration may say "lost $5" for -5).
 */
export function checkNumbers(text: string, input: unknown, allowed: number[] = []): NumberCheckResult {
  const pool: number[] = [...allowed];
  harvest(input, pool);
  const unknown: string[] = [];
  for (const raw of text.match(NUM) ?? []) {
    const clean = raw.replace(/[$,%]/g, "").replace(/^-/, "");
    const n = Number(clean);
    if (!Number.isFinite(n)) continue;
    const tol = 0.5 * Math.pow(10, -decimals(clean)) + 1e-9;
    if (!pool.some((p) => Math.abs(Math.abs(p) - n) <= tol)) unknown.push(raw);
  }
  return { ok: unknown.length === 0, unknown };
}
