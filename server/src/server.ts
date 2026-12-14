import { existsSync } from "node:fs";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { fileURLToPath } from "node:url";
import { Review } from "./review.ts";
import { PRESETS, knownRuleDays } from "./engine/rules.ts";
import { CgError } from "./data/client.ts";
import { migrate } from "./db/db.ts";
import { createNonce, requireOwner, verifySignIn } from "./auth.ts";
import { deleteWallet, getRules, latestCommit, parseRules, saveCommit, setEmail, setRules } from "./store.ts";
import { buildCommit, rulesHash, verifyCommit } from "./commit.ts";
import { listReports, saveDay } from "./persist.ts";
import { reviewForWallet, runDaily, runWeekly, startScheduler } from "./jobs.ts";
import { buildReview } from "./review.ts";
import { factsForLastWeek, narrate, NarrationResult } from "./narration.ts";
import { previewSwap, scenario } from "./options.ts";
import { CURRENCIES, Currency, usdTo } from "./data/fx.ts";
import { ATTRIBUTION } from "./attribution.ts";
import { db } from "./db/db.ts";
import { queueAndSend, releaseSample, takeSample, weeklyEmail } from "./email.ts";
import { weeklySummary } from "./weekly.ts";
import { isoDay } from "./review.ts";

const app = express();
app.set("trust proxy", 1);
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(",") ?? true }));
app.use(express.json({ limit: "20kb" }));

const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/; // base58 public key
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

// ---- tiny per-IP rate limit for the expensive routes ----
const hits = new Map<string, { n: number; reset: number }>();
function limit(max: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const k = `${req.ip}:${req.path.split("/")[2] ?? ""}`;
    const now = Date.now();
    const h = hits.get(k);
    if (!h || h.reset < now) hits.set(k, { n: 1, reset: now + 60_000 });
    else if (++h.n > max) return res.status(429).json({ error: "Too many requests. Try again in a minute." });
    next();
  };
}

// ---- review cache (rules or saved checks change => cache is dropped for that wallet) ----
const cache = new Map<string, { at: number; v: Review }>();
const inflight = new Map<string, Promise<Review>>();
const TTL = 2 * 60 * 1000; // short, so a swap just made shows up soon; a wallet is re-read at most this often
// counts how often a wallet's cache was dropped, so a review that was already running when the rules changed is not kept
const dropped = new Map<string, number>();
function dropCache(address: string) {
  dropped.set(address, (dropped.get(address) ?? 0) + 1);
  for (const m of [cache, inflight] as Map<string, unknown>[]) for (const k of [...m.keys()]) if (k.startsWith(address + ":")) m.delete(k);
}

async function getReview(address: string, preset?: string): Promise<Review> {
  const key = `${address}:${preset ?? "stored"}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const before = dropped.get(address) ?? 0;
  let p = inflight.get(key);
  if (!p) {
    p = (preset ? buildReview(address, { rules: PRESETS[preset as keyof typeof PRESETS], presetName: preset }) : reviewForWallet(address))
      .finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
    inflight.set(key, p);
  }
  const v = await p;
  if ((dropped.get(address) ?? 0) === before) cache.set(key, { at: Date.now(), v });
  return v;
}

const addr = (req: Request, res: Response): string | null => {
  const a = String(req.params.address);
  if (!ADDRESS.test(a)) {
    res.status(400).json({ error: "That does not look like a Solana address." });
    return null;
  }
  return a;
};
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

// ---- public, read-only ----
app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/api/presets", (_req, res) => res.json(PRESETS));
app.get("/api/currencies", (_req, res) => res.json(CURRENCIES));
app.get("/api/attribution", (_req, res) => res.json(ATTRIBUTION));

app.get("/api/fx/:currency", wrap(async (req, res) => {
  const c = String(req.params.currency).toLowerCase() as Currency;
  if (!CURRENCIES.includes(c)) return res.status(400).json({ error: "Unsupported currency." });
  res.json({ currency: c, perUsd: await usdTo(c), note: "Prices are USD onchain; other currencies use the USDC exchange rate." });
}));

app.get("/api/review/:address", limit(30), wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  const preset = req.query.preset as string | undefined;
  if (preset && !(preset in PRESETS)) return res.status(400).json({ error: "Unknown preset." });
  res.json(await getReview(a, preset));
}));

app.get("/api/timeline/:address", limit(30), wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  const r = await getReview(a);
  res.json({ events: r.events, ruleHistories: r.ruleHistories, dayTs: r.dayTs, suggestions: r.suggestions });
}));

// A written note is kept for an hour. A plain fallback (a failed request, say) is only kept for a minute so the next visit tries again.
const narrationCache = new Map<string, { at: number; v: NarrationResult & { facts: unknown } }>();
app.get("/api/narration/:address", limit(10), wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  const r = await getReview(a);
  const facts = factsForLastWeek(r);
  const key = `${a}:${facts.week.start}:${r.rulesPreset}:${r.rings.kept}`;
  const hit = narrationCache.get(key);
  if (hit && Date.now() - hit.at < (hit.v.source === "claude" ? 3600_000 : 60_000)) return res.json(hit.v);
  const v = { ...(await narrate(facts)), facts };
  narrationCache.set(key, { at: Date.now(), v });
  res.json(v);
}));

app.get("/api/rules/:address", wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  res.json(await getRules(a));
}));

// the words of the weekly email, so the preview in the app is exactly what would be sent
app.get("/api/weekly-email/:address", limit(30), wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  res.json(weeklySummary(await getReview(a)));
}));

// ---- the rulebook written to Solana by the person's own wallet ----
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,100}$/;

app.get("/api/rules/:address/commit", limit(30), wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  const last = await latestCommit(a);
  if (!last) return res.json({ commit: null });
  // "current" = the rules saved now are still the ones that were committed
  res.json({ commit: { ...last, current: last.hash === rulesHash((await getRules(a)).params) } });
}));

app.post("/api/rules/:address/commit/build", requireOwner, limit(10), wrap(async (req, res) => {
  const a = String(req.params.address);
  try {
    res.json(await buildCommit(a, (await getRules(a)).params));
  } catch {
    res.status(502).json({ error: "Could not reach Solana to prepare the transaction. Try again." });
  }
}));

app.post("/api/rules/:address/commit", requireOwner, limit(10), wrap(async (req, res) => {
  const a = String(req.params.address);
  const signature = String(req.body?.signature ?? "");
  if (!SIGNATURE.test(signature)) return res.status(400).json({ error: "That is not a transaction signature." });
  const hash = rulesHash((await getRules(a)).params);
  const found = await verifyCommit(signature, a, hash).catch(() => "pending" as const);
  if (found === "pending") return res.status(202).json({ pending: true });
  if (!found) return res.status(422).json({ error: "That transaction does not carry your current rules." });
  await saveCommit(a, signature, hash, found.committedAt);
  res.json({ commit: { signature, hash, committedAt: found.committedAt, current: true } });
}));

app.get("/api/reports/:address", wrap(async (req, res) => {
  const a = addr(req, res); if (!a) return;
  res.json(await listReports(a));
}));

// ---- options: a live quote re-run through the person's own rules, then an unsigned swap ----
app.post("/api/options/scenario", limit(30), wrap(async (req, res) => {
  const { address, token, fraction } = req.body ?? {};
  if (!ADDRESS.test(address ?? "") || !ADDRESS.test(token ?? "") || typeof fraction !== "number")
    return res.status(400).json({ error: "address, token and fraction are required." });
  res.json(await scenario(await getReview(address), token, fraction));
}));

app.post("/api/options/swap", limit(10), wrap(async (req, res) => {
  const { address, token, fraction } = req.body ?? {};
  if (!ADDRESS.test(address ?? "") || !ADDRESS.test(token ?? "") || typeof fraction !== "number" || !(fraction > 0 && fraction <= 1))
    return res.status(400).json({ error: "address, token and a fraction between 0 and 1 are required." });
  const h = (await getReview(address)).now.holdings.find((x) => x.token === token);
  if (!h?.balanceRaw) return res.status(404).json({ error: "You do not hold that token." });
  const raw = ((BigInt(h.balanceRaw) * BigInt(Math.round(fraction * 1000))) / 1000n).toString();
  try {
    res.json(await previewSwap(address, token, raw));
  } catch (e: any) {
    // no route etc.: a normal outcome, not a server error
    res.status(422).json({ error: e?.code === "TOKEN_NOT_TRADABLE" ? "No route to sell this token was found." : "Could not build this swap right now.", code: e?.code ?? null });
  }
}));

// ---- sign in with the wallet (proves ownership, moves no funds) ----
app.post("/api/auth/nonce", limit(20), wrap(async (req, res) => {
  const a = req.body?.address;
  if (!ADDRESS.test(a ?? "")) return res.status(400).json({ error: "Invalid address." });
  res.json(await createNonce(a));
}));

app.post("/api/auth/verify", limit(20), wrap(async (req, res) => {
  const { address, nonce, signature } = req.body ?? {};
  if (!ADDRESS.test(address ?? "") || typeof nonce !== "string" || typeof signature !== "string") return res.status(400).json({ error: "Invalid request." });
  const token = await verifySignIn(address, nonce, signature);
  if (!token) return res.status(401).json({ error: "Signature did not match this wallet." });
  res.json({ token, address });
}));

// ---- owner-only ----
app.put("/api/rules/:address", requireOwner, wrap(async (req, res) => {
  const a = String(req.params.address);
  const { preset, params } = req.body ?? {};
  let saved: Awaited<ReturnType<typeof setRules>>;
  if (params !== undefined) {
    const p = parseRules(params);
    if (!p) return res.status(400).json({ error: "Each rule must be off (null) or a number in range." });
    saved = await setRules(a, "custom", p);
  } else if (typeof preset === "string" && preset in PRESETS) saved = await setRules(a, preset as keyof typeof PRESETS, PRESETS[preset as keyof typeof PRESETS]);
  else return res.status(400).json({ error: "Send a preset name or params." });
  dropCache(a);
  res.json({ ...(await getRules(a)), pending: saved.pending });
}));

app.post("/api/track/:address", requireOwner, limit(10), wrap(async (req, res) => {
  const a = String(req.params.address);
  dropCache(a);
  const r = await getReview(a);
  await saveDay(a, r);
  res.json({ saved: true, rulesKept: r.rings.kept, of: knownRuleDays(r.rings) });
}));

app.put("/api/email/:address", requireOwner, wrap(async (req, res) => {
  const { email, weekly = true, alerts = false } = req.body ?? {}; // alerts are opt-in
  if (email !== null && (typeof email !== "string" || !EMAIL.test(email))) return res.status(400).json({ error: "That email does not look right." });
  await setEmail(String(req.params.address), email, !!weekly, !!alerts);
  res.json({ ok: true });
}));

app.get("/api/email/:address", requireOwner, wrap(async (req, res) => {
  const { rows } = await db().query("SELECT email, email_weekly AS weekly, email_alerts AS alerts FROM wallets WHERE address=$1", [String(req.params.address)]);
  res.json({ email: rows[0]?.email ?? null, weekly: rows[0]?.weekly ?? true, alerts: rows[0]?.alerts ?? false });
}));

// Sends the weekly email to the address the owner saved, so they can see exactly what it looks like.
// Nothing proves the address is theirs, so only one sample a day can reach it.
app.post("/api/email/:address/test", requireOwner, limit(3), wrap(async (req, res) => {
  const a = String(req.params.address);
  const { rows } = await db().query("SELECT email FROM wallets WHERE address=$1", [a]);
  const to = rows[0]?.email as string | undefined;
  if (!to) return res.status(400).json({ error: "Save an email address first." });
  const m = weeklyEmail(weeklySummary(await getReview(a)), process.env.APP_URL ?? "http://localhost:5173", a);
  const today = isoDay(Math.floor(Date.now() / 1000));
  if (!takeSample(to, today)) return res.json({ status: "limit", to });
  // a sample that never went out can be tried again; a sent one holds the wallet's place for the day
  await db().query("DELETE FROM outbox WHERE wallet=$1 AND kind='test' AND day=$2 AND status IN ('failed','dry_run')", [a, today]);
  const status = await queueAndSend({ wallet: a, kind: "test", day: today, to, ...m, subject: `[Sample] ${m.subject}` });
  if (status !== "sent") releaseSample(to);
  res.json({ status: status === "duplicate" ? "limit" : status, to });
}));

app.delete("/api/me/:address", requireOwner, wrap(async (req, res) => {
  await deleteWallet(String(req.params.address));
  dropCache(String(req.params.address));
  res.json({ deleted: true });
}));

// ---- manual job triggers (demo/ops), only when ADMIN_TOKEN is configured ----
app.post("/api/admin/:job", wrap(async (req, res) => {
  const t = process.env.ADMIN_TOKEN;
  const job = String(req.params.job);
  if (!t || req.headers["x-admin-token"] !== t || !["run-daily", "run-weekly"].includes(job)) return res.status(404).json({ error: "Not found." });
  const n = job === "run-daily" ? await runDaily() : await runWeekly();
  res.json({ wallets: n });
}));

// ---- built web app, when present ----
const webDist = fileURLToPath(new URL("../../web/dist", import.meta.url));
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(webDist + "/index.html"));
}

// never leak upstream details or keys
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status = err instanceof CgError ? err.status : 0;
  console.error("request failed", status, err instanceof Error ? err.message : err);
  res.status(502).json({ error: "Could not read this wallet right now. Try again in a moment." });
});

const port = Number(process.env.PORT ?? 8787);
await migrate();
app.listen(port, () => console.log(`Phron API on http://localhost:${port}`));
if (process.env.DISABLE_SCHEDULER !== "1") startScheduler();
