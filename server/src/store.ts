import { db, touchWallet } from "./db/db.ts";
import { PRESETS, Rules } from "./engine/rules.ts";
import { RuleVersion, planSave, rulesOn } from "./engine/ruleDates.ts";

export type PresetName = keyof typeof PRESETS;
export interface StoredRules {
  preset: PresetName | "custom";
  params: Rules;
}

/** Rules beyond the original five: their largest allowed value, and whether they must be whole numbers. */
const OPTIONAL_RULES: Partial<Record<keyof Rules, { max: number; int?: boolean }>> = {
  maxSwapsPerWeek: { max: 200, int: true },
  maxTradeUsd: { max: 10_000_000 },
  maxBuyAfterRisePct: { max: 10_000 },
  maxTokenCount: { max: 500, int: true },
  maxLongTailPct: { max: 100 },
  minSolReserve: { max: 10_000 },
  minLiquidityUsd: { max: 1_000_000_000 },
  maxAuthorityPct: { max: 100 },
};

const RULE_KEYS: (keyof Rules)[] = ["maxSingleTokenPct", "minUsdcPct", "minTokenAgeDays", "maxTop10Pct", "maxExitCostPct"];

/** Validate user-supplied rules. Each value is null (rule off) or a finite number in a sane range. */
export function parseRules(input: unknown): Rules | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const out = {} as Rules;
  for (const k of RULE_KEYS) {
    const v = o[k];
    if (v === null) out[k] = null;
    else if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= (k === "minTokenAgeDays" ? 3650 : 100)) out[k] = v;
    else return null;
  }
  // every other rule is optional: absent means off, so older clients that do not send them keep working
  for (const [k, spec] of Object.entries(OPTIONAL_RULES) as [keyof Rules, { max: number; int?: boolean }][]) {
    const v = o[k];
    if (v === undefined) continue;
    if (v === null) { (out as unknown as Record<string, number | null>)[k] = null; continue; }
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > spec.max || (spec.int && !Number.isInteger(v))) return null;
    (out as unknown as Record<string, number | null>)[k] = v;
  }
  return out;
}

export async function getRules(address: string): Promise<StoredRules> {
  const { rows } = await db().query("SELECT preset, params FROM rules WHERE wallet=$1", [address]);
  if (rows[0]) return { preset: rows[0].preset, params: rows[0].params };
  return { preset: "balanced", params: PRESETS.balanced };
}

const DAY_MS = 86_400_000;
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The wallet's dated rules, oldest first. Rules saved before dates existed count from the start. Empty = never saved. */
export async function getVersions(address: string): Promise<RuleVersion[]> {
  const { rows } = await db().query(
    `SELECT to_char(effective_from,'YYYY-MM-DD') AS day, params FROM rules_history WHERE wallet=$1 ORDER BY effective_from`,
    [address],
  );
  if (rows.length) return rows.map((r) => ({ from: r.day as string, rules: r.params as Rules }));
  const old = await db().query("SELECT params FROM rules WHERE wallet=$1", [address]);
  return old.rows[0] ? [{ from: "1970-01-01", rules: old.rows[0].params as Rules }] : [];
}

/** Save rules. Tighter limits start now; looser ones start tomorrow (UTC). Returns what is now waiting, if anything. */
export async function setRules(address: string, preset: PresetName | "custom", params: Rules, nowMs = Date.now()) {
  await touchWallet(address);
  const today = utcDay(nowMs), tomorrow = utcDay(nowMs + DAY_MS);
  const versions = await getVersions(address);
  const plan = planSave(versions.length ? rulesOn(versions, today, params) : null, params);
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    const put = (day: string, rules: Rules) =>
      c.query(
        `INSERT INTO rules_history(wallet,effective_from,params) VALUES ($1,$2,$3)
         ON CONFLICT (wallet,effective_from) DO UPDATE SET params=$3, created_at=now()`,
        [address, day, rules],
      );
    // keep what was saved before dates existed as the set for all earlier days
    if (versions[0]?.from === "1970-01-01") await put("1970-01-01", versions[0].rules);
    await put(today, plan.today);
    await c.query("DELETE FROM rules_history WHERE wallet=$1 AND effective_from > $2", [address, today]);
    if (plan.tomorrow) await put(tomorrow, plan.tomorrow);
    await c.query(
      `INSERT INTO rules(wallet,preset,params) VALUES ($1,$2,$3)
       ON CONFLICT (wallet) DO UPDATE SET preset=$2, params=$3, updated_at=now()`,
      [address, preset, params],
    );
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
  return { pending: plan.tomorrow ? { from: tomorrow, rules: plan.tomorrow } : null };
}

export async function saveCommit(address: string, signature: string, hash: string, committedAt: number) {
  await touchWallet(address);
  await db().query(
    "INSERT INTO rule_commits(wallet,signature,rules_hash,committed_at) VALUES ($1,$2,$3,to_timestamp($4)) ON CONFLICT DO NOTHING",
    [address, signature, hash, committedAt],
  );
}

export async function latestCommit(address: string): Promise<{ signature: string; hash: string; committedAt: number } | null> {
  const { rows } = await db().query(
    "SELECT signature, rules_hash, extract(epoch FROM committed_at)::bigint AS at FROM rule_commits WHERE wallet=$1 ORDER BY committed_at DESC LIMIT 1",
    [address],
  );
  return rows[0] ? { signature: rows[0].signature, hash: rows[0].rules_hash, committedAt: Number(rows[0].at) } : null;
}

export async function setEmail(address: string, email: string | null, weekly: boolean, alerts: boolean) {
  await touchWallet(address);
  await db().query("UPDATE wallets SET email=$2, email_weekly=$3, email_alerts=$4 WHERE address=$1", [address, email, weekly, alerts]);
}

/** Delete everything we hold about a wallet (privacy: wallet + email is personal data). */
export async function deleteWallet(address: string) {
  await db().query("DELETE FROM wallets WHERE address=$1", [address]); // cascades to every table
}
