/**
 * Dev-only stress data for break-ui checks. It reshapes a real review at the API boundary,
 * so every screen renders it exactly like live data. Switch with ?data=worst|empty|one|many in the URL.
 * Every value is something a real Solana wallet can produce (10-char Metaplex symbols, emoji tickers,
 * unknown tokens, 1,800-day-old prices, meme coins priced at 1e-9).
 */
import type { Exit, Holding, Review, TimelineEvent } from "../types";

export type DataMode = "demo" | "worst" | "empty" | "one" | "many" | "habits";
export const MODES: { id: DataMode; label: string }[] = [
  { id: "demo", label: "Demo" }, { id: "worst", label: "Worst case" }, { id: "empty", label: "Empty" }, { id: "one", label: "One" }, { id: "many", label: "200 tokens" }, { id: "habits", label: "Habits" },
];

export function currentMode(): DataMode {
  const m = new URLSearchParams(window.location.search).get("data");
  return m === "worst" || m === "empty" || m === "one" || m === "many" || m === "habits" ? m : "demo";
}

const okExit = (fraction: number, outUsdc: number, costPct: number): Exit => ({ status: "ok", fraction, outUsdc, costPct, priceImpactPct: costPct });
const base = (token: string, symbol: string | null, kind: string, paperUsd: number, sharePct: number, over: Partial<Holding> = {}): Holding => ({
  token, symbol, kind, balance: paperUsd * 1000, priceUsd: paperUsd ? paperUsd / (paperUsd * 1000) : null, paperUsd, sharePct, priceStaleDays: 0,
  exits: [okExit(1, paperUsd * 0.94, 6)], indicators: { top10Pct: 31.4, holderCount: 1200, mintAuthoritySet: false, freezeAuthoritySet: false, firstPoolCreatedAt: 1700000000 },
  facts: { ageDays: 400, top10Pct: 31.4, exitCostPct: 6 }, ...over,
});
// base58-safe: digits 1-9 only, padded with "x"
const mint = (n: number) => `Wst${n.toString(9).replace(/\d/g, (d) => String(+d + 1))}`.padEnd(44, "x");

function worstHoldings(): Holding[] {
  return [
    base(mint(1), "SOLCATSTOSS", "other", 1284903.77, 61.3, { priceStaleDays: 1800, balance: 4_200_000_000_000, priceUsd: 0.00000000812, exits: [{ status: "no_route", fraction: 1 }], indicators: { top10Pct: 98.6, holderCount: 14, mintAuthoritySet: true, freezeAuthoritySet: true, firstPoolCreatedAt: 1500000000 } }),
    base(mint(2), null, "other", 0.00031, 0.00002, { priceUsd: 0.000000000081, balance: 12, exits: [{ status: "error", fraction: 1 }] }),
    base(mint(3), "🐸PEPE", "other", 12.5, 0.0006),
    base(mint(4), "W", "other", 7.01, 0.0003, { exits: [okExit(1, 0, 100)] }),
    base(mint(5), "USDC", "stable", 9999999.99, 38.7),
    base(mint(6), "SOL", "sol", 0.22, 0.00001, { exits: [] }),
    base(mint(7), "ssol", "other", 1.04, 100, { exits: [] }),
    ...Array.from({ length: 14 }, (_, i) => base(mint(10 + i), ["POPCAT", "$ANDYONSOL", "Jito", "mSOL.e", "WIFHAT", "BODEN", "MYRO", "SLERF", "GIGA", "CHILLGUY", "FWOG", "MOODENG", "GOAT", "PNUT"][i], "other", 100 + i * 37.31, 0.01 * (i + 1))),
  ];
}

const WORD = "Aleksandra Wiśniewska-Kowalczyk";
function worstEvents(r: Review): TimelineEvent[] {
  const now = r.dayTs[r.dayTs.length - 1] ?? Date.now() / 1000;
  const out: TimelineEvent[] = [];
  for (let i = 0; i < 24; i++) {
    const day = now - i * 86400 * 2;
    out.push(i % 3 === 0
      ? { ts: day, type: "swap", token: mint(3), symbol: "SOLCATSTOSS", tokenOut: mint(5), symbolOut: "🐸PEPE", values: { amountIn: 4_200_000_000.123456, amountOut: 0.0000004, inUsd: 1284903.77, outUsd: 0.01 }, evidenceTx: ["5".repeat(88)] }
      : { ts: day, type: i % 3 === 1 ? "rule_broken" : "rule_back_within", rule: (["maxSingleTokenPct", "minUsdcPct", "minTokenAgeDays", "maxTop10Pct", "maxExitCostPct"] as const)[i % 5], token: mint(1), symbol: i % 4 === 0 ? undefined : "SOLCATSTOSS", values: { value: 99.97, limit: 20 }, evidenceTx: [] });
  }
  return out;
}

export function applyMode(r: Review, mode: DataMode): Review {
  if (mode === "demo") return r;
  const c: Review = structuredClone(r);
  const total = (hs: Holding[]) => hs.reduce((n, h) => n + h.paperUsd, 0);
  if (mode === "habits") {
    // switch both habit rules on, with a quiet history and two busy days at the end
    const n = c.dayTs.length;
    const swapDays = Array.from({ length: n }, (_, i) => (i < 6 ? "unknown" : i < n - 3 ? "ok" : "breach")) as ("ok" | "breach" | "unknown")[];
    const tradeDays = Array.from({ length: n }, (_, i) => (i < n - 2 ? "ok" : "breach")) as ("ok" | "breach" | "unknown")[];
    c.rules = { ...c.rules, maxSwapsPerWeek: 5, maxTradeUsd: 250, maxBuyAfterRisePct: 50, maxTokenCount: 8, maxLongTailPct: 60, minSolReserve: 0.05, minLiquidityUsd: 50000, maxAuthorityPct: 25 };
    const extra = (rule: "maxBuyAfterRisePct" | "maxTokenCount" | "maxLongTailPct" | "minSolReserve" | "minLiquidityUsd" | "maxAuthorityPct", last: "ok" | "breach" | "unknown", value: number) => {
      const days = Array.from({ length: n }, (_, i) => (i === n - 1 ? last : i < n - 5 && rule === "minLiquidityUsd" ? "unknown" : "ok")) as ("ok" | "breach" | "unknown")[];
      c.ruleHistories.push({ rule, days, breachDays: days.filter((d) => d === "breach").length, evaluatedDays: days.filter((d) => d !== "unknown").length });
      (c.ruleSeries ??= {})[rule] = days.map((d, i) => (d === "unknown" ? null : i === n - 1 ? value : value * 0.5));
    };
    c.ruleHistories = [
      ...c.ruleHistories,
      { rule: "maxSwapsPerWeek", days: swapDays, breachDays: swapDays.filter((d) => d === "breach").length, evaluatedDays: swapDays.filter((d) => d !== "unknown").length },
      { rule: "maxTradeUsd", days: tradeDays, breachDays: tradeDays.filter((d) => d === "breach").length, evaluatedDays: n },
    ];
    extra("maxBuyAfterRisePct", "breach", 120); extra("maxTokenCount", "breach", 11); extra("maxLongTailPct", "ok", 40);
    extra("minSolReserve", "breach", 0.012); extra("minLiquidityUsd", "breach", 8000); extra("maxAuthorityPct", "breach", 55);
    c.today = [
      ...c.today,
      { rule: "maxSwapsPerWeek", ring: "habits", status: "breach", value: 21, limit: 5 },
      { rule: "maxTradeUsd", ring: "habits", status: "breach", value: 997, limit: 250 },
      { rule: "maxBuyAfterRisePct", ring: "habits", status: "breach", value: 120, limit: 50 },
      { rule: "maxTokenCount", ring: "allocation", status: "breach", value: 11, limit: 8 },
      { rule: "minSolReserve", ring: "exitReady", status: "breach", value: 0.012, limit: 0.05 },
      { rule: "minLiquidityUsd", ring: "exposure", status: "breach", value: 8000, limit: 50000, token: c.now.holdings[0]?.token },
      { rule: "maxAuthorityPct", ring: "exposure", status: "breach", value: 55, limit: 25 },
    ];
    c.ruleSeries = {
      ...(c.ruleSeries ?? {}),
      maxSwapsPerWeek: Array.from({ length: n }, (_, i) => (i < 6 ? null : i < n - 3 ? (i % 4) : 6 + (i - (n - 3)) * 8)),
      maxTradeUsd: Array.from({ length: n }, (_, i) => (i < n - 2 ? (i % 5) * 20 : 420 + (i - (n - 2)) * 300)),
    };
    return c;
  }
  if (mode === "empty") {
    c.now = { totalUsd: 0, holdings: [], unpriced: [] };
    c.today = []; c.observations = []; c.events = []; c.dataNotes = []; c.weeks = [];
    c.ruleHistories = c.ruleHistories.map((h) => ({ ...h, days: h.days.map(() => "unknown" as const), breachDays: 0, evaluatedDays: 0 }));
    return c;
  }
  if (mode === "one") {
    const h = base(mint(1), "BONK", "other", 1, 100, { exits: [okExit(1, 0.99, 1)] });
    c.now = { totalUsd: 1, holdings: [h], unpriced: [{ token: mint(2), symbol: "WEN", balance: 1 }] };
    c.events = c.events.slice(0, 1); c.observations = c.observations.slice(0, 1);
    c.today = c.today.map((t) => (t.token ? { ...t, token: mint(1) } : t));
    return c;
  }
  if (mode === "many") {
    const hs = Array.from({ length: 200 }, (_, i) => base(mint(100 + i), `TKN${i}`, "other", 500 - i, 0.5));
    c.now = { totalUsd: total(hs), holdings: hs, unpriced: Array.from({ length: 30 }, (_, i) => ({ token: mint(400 + i), symbol: null, balance: i })) };
    return c;
  }
  const hs = worstHoldings();
  c.now = {
    totalUsd: total(hs),
    holdings: hs,
    unpriced: [
      { token: mint(300), symbol: "A-very-long-ticker-that-metadata-allows", balance: 1 },
      { token: mint(301), symbol: null, balance: 1 },
      { token: mint(302), symbol: WORD.slice(0, 32), balance: 3 },
      ...Array.from({ length: 12 }, (_, i) => ({ token: mint(310 + i), symbol: i % 2 ? null : `UNK${i}`, balance: i })),
    ],
  };
  c.events = worstEvents(c);
  c.today = c.today.map((t) => (t.token ? { ...t, token: t.rule === "minUsdcPct" ? mint(5) : mint(1) } : t));
  c.observations = [
    { kind: "no_route", token: mint(1), symbol: "SOLCATSTOSS", values: {}, text: "SOLCATSTOSS shows $1,284,903.77 on paper, but no route to sell it was found right now. Paper value is not exit value, and the last trade was 1,800 days ago." },
    { kind: "stale_price", token: mint(1), symbol: "SOLCATSTOSS", values: {}, text: "SOLCATSTOSS has not traded for 1800 days, so its $1,284,903.77 value is the last known price, not a current one." },
  ];
  c.dataNotes = ["Holder data was unavailable for 9 tokens, so exposure on those days is unknown. ".repeat(3)];
  return c;
}
