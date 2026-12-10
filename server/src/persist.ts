import { db, touchWallet } from "./db/db.ts";
import { RuleCheck } from "./engine/rules.ts";
import { Review, isoDay } from "./review.ts";

/** Previously saved daily checks for a wallet, keyed by UTC date. */
export async function loadPersistedChecks(address: string, days = 60): Promise<Map<string, RuleCheck[]>> {
  const { rows } = await db().query(
    `SELECT to_char(day,'YYYY-MM-DD') AS day, rule, ring, token, status, value, lim
     FROM rule_checks WHERE wallet=$1 AND day >= (now() - ($2 || ' days')::interval)::date ORDER BY day`,
    [address, String(days)],
  );
  const m = new Map<string, RuleCheck[]>();
  for (const r of rows) {
    const list = m.get(r.day) ?? [];
    list.push({ rule: r.rule, ring: r.ring, status: r.status, value: r.value, limit: r.lim, token: r.token || undefined });
    m.set(r.day, list);
  }
  return m;
}

/** Save today's snapshot, rule checks and events for a tracked wallet. Idempotent per day. */
export async function saveDay(address: string, r: Review) {
  const day = isoDay(Math.floor(Date.parse(r.generatedAt) / 1000));
  await touchWallet(address);
  const c = await db().connect();
  try {
    await c.query("BEGIN");
    for (const h of r.now.holdings) {
      await c.query(
        `INSERT INTO snapshots(wallet,day,token,symbol,balance,price_usd,value_usd,reserve_usd)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (wallet,day,token) DO UPDATE SET balance=$5, price_usd=$6, value_usd=$7, reserve_usd=$8`,
        [address, day, h.token, h.symbol, h.balance, h.priceUsd, h.paperUsd, null],
      );
    }
    await c.query("DELETE FROM rule_checks WHERE wallet=$1 AND day=$2", [address, day]);
    for (const k of r.today) {
      await c.query(
        `INSERT INTO rule_checks(wallet,day,rule,token,ring,status,value,lim) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (wallet,day,rule,token) DO UPDATE SET status=$6, value=$7, lim=$8`,
        [address, day, k.rule, k.token ?? "", k.ring, k.status, k.value, k.limit],
      );
    }
    for (const e of r.events) {
      await c.query(
        `INSERT INTO events(wallet,ts,type,rule,token,summary,evidence_tx) VALUES ($1,to_timestamp($2),$3,$4,$5,$6,$7)
         ON CONFLICT (wallet,type,rule,token,ts) DO NOTHING`,
        [address, e.ts, e.type, e.rule ?? "", e.token ?? "", { values: e.values, symbol: e.symbol, tokenOut: e.tokenOut, symbolOut: e.symbolOut }, e.evidenceTx],
      );
    }
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

export async function saveReport(address: string, weekStart: string, metrics: unknown, narration: string, source: string) {
  await db().query(
    `INSERT INTO reports(wallet,week_start,metrics,narration,narration_source) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (wallet,week_start) DO UPDATE SET metrics=$3, narration=$4, narration_source=$5, created_at=now()`,
    [address, weekStart, metrics, narration, source],
  );
}

export async function listReports(address: string) {
  const { rows } = await db().query(
    "SELECT to_char(week_start,'YYYY-MM-DD') AS week_start, narration, narration_source, created_at FROM reports WHERE wallet=$1 ORDER BY week_start DESC LIMIT 12",
    [address],
  );
  return rows;
}

export async function trackedWallets(): Promise<{ address: string; email: string | null; email_weekly: boolean; email_alerts: boolean }[]> {
  const { rows } = await db().query("SELECT address, email, email_weekly, email_alerts FROM wallets WHERE last_seen > now() - interval '60 days'");
  return rows;
}
