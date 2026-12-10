// Probe 1: find candidate wallets and inspect balances shape.
import { cg, save, callCount } from "./cg.ts";

const OUT = process.argv[2];
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";

const cands = new Set<string>();
for (const t of [WIF, BONK]) {
  const r = await cg(`/onchain/networks/solana/tokens/${t}/top_holders`, { holders: 40 });
  console.log("top_holders", t.slice(0, 6), r.status);
  if (r.status === 200) {
    save(OUT, `top_holders_${t.slice(0, 6)}`, r.body);
    for (const h of r.body.data.attributes.holders) if (!h.label) cands.add(h.address);
  } else console.log(JSON.stringify(r.body).slice(0, 300));
}
console.log("unlabelled candidates:", cands.size);

const rows: any[] = [];
for (const addr of [...cands].slice(0, 25)) {
  const r = await cg(`/onchain/wallets/${addr}/balances`, { networks: "solana", per_page: 100 });
  if (r.status !== 200) { console.log(addr, r.status, JSON.stringify(r.body).slice(0, 150)); continue; }
  const a = r.body.data.attributes;
  const bal = a.balances ?? [];
  const priced = bal.filter((b: any) => b.value_usd > 1).length;
  rows.push({ addr, total: a.total_value_usd, holdings: a.total_holdings, priced });
  save(OUT, `balances_${addr.slice(0, 6)}`, r.body);
}
rows.sort((x, y) => y.priced - x.priced);
console.table(rows.slice(0, 12));
console.log("calls:", callCount());
