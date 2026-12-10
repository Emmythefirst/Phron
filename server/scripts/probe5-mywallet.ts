// Probe 5: inspect one wallet (address from argv): balances, 30-day trades/transfers, longer history.
import { cg } from "./cg.ts";

const addr = process.argv[2];
const day = 86400;
const now = Math.floor(Date.now() / 1000);

const bal = await cg(`/onchain/wallets/${addr}/balances`, { networks: "solana", per_page: 100 });
console.log("balances", bal.status);
if (bal.status === 200) {
  const a = bal.body.data.attributes;
  console.log("total_value_usd", a.total_value_usd, "holdings", a.total_holdings);
  for (const b of a.balances)
    console.log(` ${String(b.symbol ?? "?").padEnd(10)} ${b.token_type.padEnd(6)} bal=${Number(b.balance).toPrecision(6).padEnd(12)} usd=${b.value_usd == null ? "null" : Number(b.value_usd).toFixed(2)} reserve=${b.total_reserve_in_usd ?? "null"} ${b.address.slice(0, 8)}`);
} else console.log(JSON.stringify(bal.body).slice(0, 300));

for (const kind of ["trades", "transfers"] as const) {
  const per: number[] = [];
  for (let w = 0; w < 12; w++) {
    const r = await cg(`/onchain/networks/solana/wallets/${addr}/${kind}`, { from: now - (w + 1) * 30 * day, to: now - w * 30 * day, per_page: 300 });
    per.push(r.status === 200 ? r.body.data.length : -r.status);
  }
  console.log(kind, "rows per 30-day window, newest first (12 windows = 1 year):", per.join(","));
}
