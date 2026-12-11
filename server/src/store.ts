import { db, touchWallet } from "./db/db.ts";
import { PRESETS, Rules } from "./engine/rules.ts";

export type PresetName = keyof typeof PRESETS;
export interface StoredRules {
  preset: PresetName | "custom";
  params: Rules;
}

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
  // habit rules are optional: absent means off, so older clients that do not send them keep working
  const swaps = o.maxSwapsPerWeek;
  if (swaps === null) out.maxSwapsPerWeek = null;
  else if (swaps !== undefined) {
    if (typeof swaps === "number" && Number.isInteger(swaps) && swaps >= 0 && swaps <= 200) out.maxSwapsPerWeek = swaps;
    else return null;
  }
  const trade = o.maxTradeUsd;
  if (trade === null) out.maxTradeUsd = null;
  else if (trade !== undefined) {
    if (typeof trade === "number" && Number.isFinite(trade) && trade >= 0 && trade <= 10_000_000) out.maxTradeUsd = trade;
    else return null;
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
