// Probe 2: find casual-looking wallets (few tokens, modest value) with trade activity.
import { cg, save, callCount } from "./cg.ts";

const OUT = process.argv[2];
const pools = await cg("/onchain/networks/solana/trending_pools", { page: 1 });
console.log("trending_pools", pools.status);
save(OUT, "trending_pools", pools.body);
const poolAddrs: string[] = (pools.body.data ?? []).slice(0, 8).map((p: any) => p.attributes.address);

const traders = new Set<string>();
for (const p of poolAddrs) {
  const r = await cg(`/onchain/networks/solana/pools/${p}/trades`);
  if (r.status !== 200) { console.log("pool trades", p.slice(0, 6), r.status, JSON.stringify(r.body).slice(0, 120)); continue; }
  for (const t of r.body.data) traders.add(t.attributes.tx_from_address);
}
console.log("traders:", traders.size);

const found: any[] = [];
for (const addr of traders) {
  if (found.length >= 8) break;
  const r = await cg(`/onchain/wallets/${addr}/balances`, { networks: "solana", per_page: 100 });
  if (r.status !== 200) continue;
  const a = r.body.data.attributes;
  const tot = Number(a.total_value_usd);
  const n = Number(a.total_holdings);
  if (n >= 3 && n <= 20 && tot >= 300 && tot <= 100000) {
    found.push({ addr, total: Math.round(tot), holdings: n });
    save(OUT, `casual_balances_${addr.slice(0, 6)}`, r.body);
  }
}
console.table(found);
console.log("calls:", callCount());
