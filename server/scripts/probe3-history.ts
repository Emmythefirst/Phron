// Probe 3: trades/transfers volume, windows, lookback, balances shape, PnL.
import { cg, save, callCount } from "./cg.ts";

const OUT = process.argv[2];
const WALLETS = [
  "3Npw5HaxWB9R2zy2ZKnH3tLeuCipC3zykAqBxDvqEJt8",
  "DvBdKWVUZY2ju4UaTWZLWSkMGp9n91H3hU8NzMnqw63j",
  "31bXo3W4DxNa6TZ1uMdi8YidCDW1Q1qewXaPJr7KerUU",
  "2rtb3MR17RVAzfegYiq4XE1RAJaSpAdeMUfftkAMD7EE",
  "8vuM4juR4gGbUVz3v272KZ974ryQeafs2UEY8Xm72eXf",
  "7WxRubUScHs2eSPdSxmF8QXmBQchPEyLvmXUGepRjJ59",
];
const day = 86400;
const now = Math.floor(Date.now() / 1000);

async function pageAll(kind: "trades" | "transfers", addr: string, from: number, to: number, cap = 8) {
  let cursor: string | undefined;
  const rows: any[] = [];
  let status = 0;
  for (let i = 0; i < cap; i++) {
    const r = await cg(`/onchain/networks/solana/wallets/${addr}/${kind}`, { from, to, per_page: 300, cursor });
    status = r.status;
    if (r.status !== 200) return { status, rows, err: JSON.stringify(r.body).slice(0, 200) };
    rows.push(...r.body.data);
    cursor = r.body.meta?.next_cursor;
    if (!cursor) break;
  }
  return { status, rows, err: undefined as string | undefined };
}

const summary: any[] = [];
for (const addr of WALLETS) {
  const tr = await pageAll("trades", addr, now - 30 * day, now);
  const xf = await pageAll("transfers", addr, now - 30 * day, now);
  summary.push({
    addr: addr.slice(0, 6),
    trades30: tr.rows.length, trStatus: tr.status,
    transfers30: xf.rows.length, xfStatus: xf.status,
  });
  if (tr.rows.length) save(OUT, `trades_${addr.slice(0, 6)}`, tr.rows);
  if (xf.rows.length) save(OUT, `transfers_${addr.slice(0, 6)}`, xf.rows);
}
console.table(summary);

// Window rule and lookback, on the first wallet with trades
const best = summary.sort((a, b) => b.trades30 - a.trades30)[0];
const addr = WALLETS.find((w) => w.startsWith(best.addr))!;
console.log("lookback tests on", best.addr);
const over = await cg(`/onchain/networks/solana/wallets/${addr}/trades`, { from: now - 31 * day, to: now });
console.log("31-day window ->", over.status, JSON.stringify(over.body).slice(0, 160));
const onlyFrom = await cg(`/onchain/networks/solana/wallets/${addr}/trades`, { from: now - 5 * day });
console.log("only from ->", onlyFrom.status, JSON.stringify(onlyFrom.body).slice(0, 120));
for (const [label, a, b] of [["30-60d", 60, 30], ["60-90d", 90, 60], ["150-180d", 180, 150], ["330-360d", 360, 330]] as const) {
  const t = await pageAll("trades", addr, now - a * day, now - b * day, 3);
  const x = await pageAll("transfers", addr, now - a * day, now - b * day, 3);
  console.log(label, "trades", t.status, t.rows.length, t.err ?? "", "| transfers", x.status, x.rows.length, x.err ?? "");
}

// Balances shape: native SOL and unpriced tokens
const bal = await cg(`/onchain/wallets/${addr}/balances`, { networks: "solana", per_page: 100 });
const list = bal.body.data.attributes.balances;
console.log("native entries:", JSON.stringify(list.filter((b: any) => b.token_type === "native")));
console.log("null-price or zero-value sample:", JSON.stringify(list.filter((b: any) => b.price_usd == null || Number(b.value_usd) === 0).slice(0, 3)));
console.log("first entry:", JSON.stringify(list[0]));
console.log("top-level attrs keys:", Object.keys(bal.body.data.attributes), "networks:", JSON.stringify(bal.body.data.attributes.networks));
save(OUT, `balances_${addr.slice(0, 6)}`, bal.body);

// PnL
const pnl = await cg(`/onchain/wallets/${addr}/pnl`, { networks: "solana", per_page: 50 });
console.log("pnl", pnl.status, JSON.stringify(pnl.body).slice(0, 700));
save(OUT, `pnl_${addr.slice(0, 6)}`, pnl.body);
console.log("calls:", callCount());
