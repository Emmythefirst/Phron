import { db, touchWallet } from "./db/db.ts";
import { PRESETS, Rules } from "./engine/rules.ts";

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

export async function setRules(address: string, preset: PresetName | "custom", params: Rules) {
  await touchWallet(address);
  await db().query(
    `INSERT INTO rules(wallet,preset,params) VALUES ($1,$2,$3)
     ON CONFLICT (wallet) DO UPDATE SET preset=$2, params=$3, updated_at=now()`,
    [address, preset, params],
  );
}

export async function setEmail(address: string, email: string | null, weekly: boolean, alerts: boolean) {
  await touchWallet(address);
  await db().query("UPDATE wallets SET email=$2, email_weekly=$3, email_alerts=$4 WHERE address=$1", [address, email, weekly, alerts]);
}

/** Delete everything we hold about a wallet (privacy: wallet + email is personal data). */
export async function deleteWallet(address: string) {
  await db().query("DELETE FROM wallets WHERE address=$1", [address]); // cascades to every table
}
