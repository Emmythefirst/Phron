// End-to-end check against a RUNNING server (npm start with DISABLE_SCHEDULER=1 and ADMIN_TOKEN set).
// Usage: BASE=http://localhost:8787 ADMIN_TOKEN=... npx tsx scripts/e2e.ts
import nacl from "tweetnacl";
import bs58 from "bs58";
import "../src/data/client.ts";
import { db, closeDb } from "../src/db/db.ts";

const BASE = process.env.BASE ?? "http://localhost:8787";
const ADMIN = process.env.ADMIN_TOKEN ?? "";
const MINE = "6RLAFxADqA74R1JKBp4Nc1sJEZuyPLCpTT9JRvpaWAWE";
const PUB = "2rtb3MR17RVAzfegYiq4XE1RAJaSpAdeMUfftkAMD7EE";
const WENX = "ADCSsqzufAJNnDBHXsX89M9T6NCGndBHLwLG55FQJn3u";

let pass = 0, fail = 0;
const ok = (name: string, cond: boolean, extra = "") => { (cond ? pass++ : fail++); console.log(`${cond ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); };
async function call(method: string, path: string, body?: unknown, token?: string, headers: Record<string, string> = {}) {
  const res = await fetch(BASE + path, { method, headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json().catch(() => null) as any };
}
async function login(kp: nacl.SignKeyPair) {
  const address = bs58.encode(kp.publicKey);
  const n = await call("POST", "/api/auth/nonce", { address });
  const sig = nacl.sign.detached(new TextEncoder().encode(n.body.message), kp.secretKey);
  const v = await call("POST", "/api/auth/verify", { address, nonce: n.body.nonce, signature: Buffer.from(sig).toString("base64") });
  return { address, nonce: n.body.nonce, message: n.body.message, sig, v };
}

// ---- public ----
ok("health", (await call("GET", "/api/health")).body?.ok === true);
ok("sample wallet", (await call("GET", "/api/sample")).body?.address === MINE);
ok("rejects a bad address", (await call("GET", "/api/review/notanaddress")).status === 400);
const fx = await call("GET", "/api/fx/ngn");
ok("fx ngn", fx.status === 200 && fx.body.perUsd > 100, `perUsd=${fx.body?.perUsd}`);
ok("fx rejects unknown currency", (await call("GET", "/api/fx/xyz")).status === 400);

const r = await call("GET", `/api/review/${MINE}`);
ok("review of my wallet", r.status === 200 && r.body.now.totalUsd > 50, `total=${r.body?.now?.totalUsd}`);
ok("weeks reconcile (identity gap ~0)", r.body.weeks.every((w: any) => Math.abs(w.result.identityGapUsd) < 1e-6));
ok("locked-in + on-paper = performance + costs", r.body.weeks.every((w: any) => Math.abs(w.pnl.totalBeforeCostsUsd - (w.result.performanceUsd + w.result.executionCostUsd)) < 1e-6));
ok("observation says no route for WENX first", r.body.observations[0]?.kind === "no_route", r.body.observations[0]?.text);
ok("rule histories present for 56 days + today", r.body.ruleHistories.every((h: any) => h.days.length === 57));
ok("timeline events have no advice wording", JSON.stringify(r.body.observations).match(/\b(safe|should|mistake)\b/i) === null);
const tl = await call("GET", `/api/timeline/${MINE}`);
ok("timeline", tl.status === 200 && Array.isArray(tl.body.events) && tl.body.suggestions.candidates.length === 4);
const nar = await call("GET", `/api/narration/${MINE}`);
ok("narration returns text with a source", nar.status === 200 && nar.body.text.length > 40, `source=${nar.body?.source} reason=${nar.body?.fallbackReason ?? "-"}`);
if (process.env.ANTHROPIC_API_KEY) ok("narration written by Claude (key configured)", nar.body?.source === "claude", `fallback=${nar.body?.fallbackReason ?? "-"}`);
const at = await call("GET", "/api/attribution");
ok("attribution endpoint: CoinGecko API credit with link + UTM", at.body?.data?.plainText === "Powered by CoinGecko API" && /utm_source=phron/.test(at.body?.data?.url ?? ""));
ok("attribution: swap quotes credited to Jupiter, not CoinGecko", at.body?.quotes?.label === "Jupiter");
ok("review carries attribution", r.body?.attribution?.data?.label === "CoinGecko API");
ok("narration disclaimer present", /not financial advice/i.test(nar.body?.text ?? ""));
ok("preset query works", (await call("GET", `/api/review/${MINE}?preset=bold`)).body?.rulesPreset === "bold");
ok("unknown preset rejected", (await call("GET", `/api/review/${MINE}?preset=nope`)).status === 400);

// ---- options ----
const sc = await call("POST", "/api/options/scenario", { address: MINE, token: WENX, fraction: 0.5 });
ok("scenario: WENX has no route (paper value is not exit value)", sc.body?.status === "no_route");
const sw = await call("POST", "/api/options/swap", { address: MINE, token: WENX, fraction: 0.5 });
ok("swap: no route is a clean 422", sw.status === 422, sw.body?.error);
const pub = await call("GET", `/api/review/${PUB}`);
const gta = pub.body.now.holdings.find((h: any) => h.exits?.[2]?.status === "ok");
if (gta) {
  const s2 = await call("POST", "/api/options/scenario", { address: PUB, token: gta.token, fraction: 0.5 });
  ok("scenario: routed token returns exit cost and rule changes", s2.body?.status === "ok" && s2.body.exitCostPct >= 0, `${gta.symbol} cost=${s2.body?.exitCostPct?.toFixed?.(2)}% shareAfter=${s2.body?.shareAfterPct?.toFixed?.(1)}%`);
  const s3 = await call("POST", "/api/options/swap", { address: PUB, token: gta.token, fraction: 0.25 });
  ok("swap preview builds an UNSIGNED tx and simulates", s3.status === 200 && typeof s3.body.swapTransaction === "string", `sim.ok=${s3.body?.simulation?.ok} err=${s3.body?.simulation?.error}`);
}

// ---- auth ----
const kp = nacl.sign.keyPair();
const L = await login(kp);
ok("sign-in with a real signature", L.v.status === 200 && !!L.v.body.token);
const token = L.v.body.token as string;
const replay = await call("POST", "/api/auth/verify", { address: L.address, nonce: L.nonce, signature: Buffer.from(L.sig).toString("base64") });
ok("nonce is single-use (replay rejected)", replay.status === 401);
const other = nacl.sign.keyPair();
const n2 = await call("POST", "/api/auth/nonce", { address: L.address });
const forged = nacl.sign.detached(new TextEncoder().encode(n2.body.message), other.secretKey);
ok("signature from another key rejected", (await call("POST", "/api/auth/verify", { address: L.address, nonce: n2.body.nonce, signature: Buffer.from(forged).toString("base64") })).status === 401);
ok("no token => 401", (await call("PUT", `/api/rules/${L.address}`, { preset: "careful" })).status === 401);
ok("someone else's token => 403", (await call("PUT", `/api/rules/${MINE}`, { preset: "careful" }, token)).status === 403);
ok("owner sets a preset", (await call("PUT", `/api/rules/${L.address}`, { preset: "careful" }, token)).body?.preset === "careful");
const custom = { maxSingleTokenPct: 15, minUsdcPct: null, minTokenAgeDays: 14, maxTop10Pct: 45, maxExitCostPct: 4 };
ok("owner sets custom rules", (await call("PUT", `/api/rules/${L.address}`, { params: custom }, token)).body?.preset === "custom");
ok("invalid rules rejected", (await call("PUT", `/api/rules/${L.address}`, { params: { ...custom, maxSingleTokenPct: 500 } }, token)).status === 400);
ok("rules persisted", (await call("GET", `/api/rules/${L.address}`)).body?.params?.maxSingleTokenPct === 15);
ok("bad email rejected", (await call("PUT", `/api/email/${L.address}`, { email: "nope" }, token)).status === 400);
ok("email saved", (await call("PUT", `/api/email/${L.address}`, { email: "test@example.com" }, token)).status === 200);
const empty = await call("POST", `/api/track/${L.address}`, undefined, token);
ok("an empty wallet can be tracked without errors", empty.status === 200, JSON.stringify(empty.body));

// ---- jobs with a real wallet, a dry-run email, and dedupe ----
await db().query("INSERT INTO wallets(address,email) VALUES ($1,'jobs@example.com') ON CONFLICT (address) DO UPDATE SET email='jobs@example.com', last_seen=now()", [PUB]);
if (ADMIN) {
  const d = await call("POST", "/api/admin/run-daily", {}, undefined, { "x-admin-token": ADMIN });
  ok("daily job runs", d.status === 200, JSON.stringify(d.body));
  const w1 = await call("POST", "/api/admin/run-weekly", {}, undefined, { "x-admin-token": ADMIN });
  ok("weekly job runs", w1.status === 200);
  await call("POST", "/api/admin/run-weekly", {}, undefined, { "x-admin-token": ADMIN });
  const ob = await db().query("SELECT kind,status FROM outbox WHERE wallet=$1", [PUB]);
  ok("weekly email: exactly one per day (dedupe), dry-run without a mail key", ob.rows.filter((x) => x.kind === "weekly").length === 1, JSON.stringify(ob.rows));
  const snaps = await db().query("SELECT count(*)::int AS n FROM snapshots WHERE wallet=$1", [PUB]);
  const checks = await db().query("SELECT count(*)::int AS n FROM rule_checks WHERE wallet=$1", [PUB]);
  ok("daily snapshot + rule checks saved", snaps.rows[0].n > 0 && checks.rows[0].n > 0, `snapshots=${snaps.rows[0].n} checks=${checks.rows[0].n}`);
  ok("weekly report saved", (await call("GET", `/api/reports/${PUB}`)).body?.length === 1);
  ok("admin route hidden without token", (await call("POST", "/api/admin/run-daily", {})).status === 404);
}

// ---- privacy: deletion removes everything ----
ok("delete my data", (await call("DELETE", `/api/me/${L.address}`, undefined, token)).body?.deleted === true);
ok("rules gone after delete", (await call("GET", `/api/rules/${L.address}`)).body?.preset === "balanced");
await db().query("DELETE FROM wallets WHERE address=$1", [PUB]);
const left = await db().query("SELECT (SELECT count(*) FROM snapshots WHERE wallet=ANY($1)) + (SELECT count(*) FROM outbox WHERE wallet=ANY($1)) + (SELECT count(*) FROM reports WHERE wallet=ANY($1)) AS n", [[PUB, L.address]]);
ok("cascade delete leaves no rows behind", Number(left.rows[0].n) === 0);

console.log(`\n${pass} passed, ${fail} failed`);
await closeDb();
process.exit(fail ? 1 : 0);
