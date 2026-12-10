// Probe 4: token info, pools (age), OHLCV, simple fiat price, call headers.
import { cg, save } from "./cg.ts";

const OUT = process.argv[2];
const TOKEN = "7jHGjfwer6d7eMjvPuHJdxpRxsQk7TDZ7BxVyHEFpump"; // sample long-tail token seen in probe 3

const info = await cg(`/onchain/networks/solana/tokens/${TOKEN}/info`);
console.log("info", info.status);
save(OUT, "info", info.body);
const ia = info.body?.data?.attributes ?? {};
console.log("info keys:", Object.keys(ia).join(","));
console.log("holders:", JSON.stringify(ia.holders), "mint/freeze:", ia.mint_authority, ia.freeze_authority, "honeypot:", ia.is_honeypot);

const pools = await cg(`/onchain/networks/solana/tokens/${TOKEN}/pools`, { page: 1 });
console.log("pools", pools.status);
save(OUT, "pools", pools.body);
const p0 = pools.body?.data?.[0]?.attributes ?? {};
console.log("pool keys:", Object.keys(p0).join(","));
console.log("pool_created_at:", p0.pool_created_at, "reserve:", p0.reserve_in_usd);

const t = await cg(`/onchain/networks/solana/tokens/${TOKEN}`);
console.log("token detail", t.status, Object.keys(t.body?.data?.attributes ?? {}).join(","));

const oh = await cg(`/onchain/networks/solana/tokens/${TOKEN}/ohlcv/day`, { limit: 100, include_empty_intervals: false });
console.log("ohlcv day", oh.status, "candles", oh.body?.data?.attributes?.ohlcv_list?.length);
const oh2 = await cg(`/onchain/networks/solana/tokens/So11111111111111111111111111111111111111112/ohlcv/hour`, { aggregate: 1, limit: 200 });
console.log("sol ohlcv hour", oh2.status, "candles", oh2.body?.data?.attributes?.ohlcv_list?.length);

const fx = await cg(`/simple/price`, { ids: "usd-coin", vs_currencies: "usd,ngn,eur,php" });
console.log("fx", fx.status, JSON.stringify(fx.body));

const tp = await cg(`/onchain/simple/networks/solana/token_price/${TOKEN},So11111111111111111111111111111111111111112`, {
  include_market_cap: true, include_24hr_price_change: true,
});
console.log("onchain token_price", tp.status, JSON.stringify(tp.body).slice(0, 400));

const res = await fetch("https://pro-api.coingecko.com/api/v3/ping", { headers: { "x-cg-pro-api-key": process.env.COINGECKO_API_KEY! } });
console.log("rate headers:", [...res.headers].filter(([k]) => /rate|limit|credit|retry/i.test(k)));
