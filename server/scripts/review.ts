// Usage: npx tsx scripts/review.ts <address> [outfile.json]
import { writeFileSync } from "node:fs";
import { buildReview } from "../src/review.ts";

const addr = process.argv[2];
const t0 = Date.now();
const r = await buildReview(addr);
console.log(`built in ${((Date.now() - t0) / 1000).toFixed(1)}s, ${r.apiCalls} CoinGecko calls`);
console.log("total now $", r.now.totalUsd.toFixed(2), "| rings kept", `${r.rings.kept}/${r.rings.total}`, JSON.stringify(r.rings.rings));
for (const h of r.now.holdings.slice(0, 8))
  console.log(` ${String(h.symbol ?? "?").padEnd(10)} ${h.kind.padEnd(6)} paper=${h.paperUsd?.toFixed(2) ?? "null"} share=${h.sharePct?.toFixed(1) ?? "-"}% stale=${h.priceStaleDays ?? "-"}d exits=${h.exits.map((e) => (e.status === "ok" ? e.costPct.toFixed(1) + "%" : e.status)).join("/")} top10=${h.indicators?.top10Pct ?? "-"}`);
console.log("unpriced:", r.now.unpriced.map((u) => u.symbol).join(", "));
console.log("today checks:", r.today.map((c) => `${c.rule}:${c.status}`).join(" "));
for (const w of r.weeks) {
  const x = w.result;
  console.log(new Date(w.startTs * 1000).toISOString().slice(0, 10), `V0=${x.startValueUsd.toFixed(2)} V1=${x.endValueUsd.toFixed(2)} perf=${x.performanceUsd.toFixed(2)} market=${x.marketEffectUsd.toFixed(2)} trade=${x.tradingEffectNetUsd.toFixed(2)} cost=${x.executionCostUsd.toFixed(2)} flows=${w.flows} swaps=${w.swaps} gap=${x.identityGapUsd.toExponential(1)} unpriced=${x.unpriced.length}`);
}
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(r, null, 2));
