import { readFileSync } from "node:fs";
import pg from "pg";
import "../data/client.ts"; // loads .env

let pool: pg.Pool | null = null;

export function db(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
    pool = new pg.Pool({ connectionString: url, max: 8 });
  }
  return pool;
}

export async function migrate() {
  const sql = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  await db().query(sql);
}

export async function closeDb() {
  await pool?.end();
  pool = null;
}

/** Make sure a wallet row exists and refresh last_seen. */
export async function touchWallet(address: string) {
  await db().query(
    `INSERT INTO wallets(address) VALUES ($1)
     ON CONFLICT (address) DO UPDATE SET last_seen = now()`,
    [address],
  );
}
