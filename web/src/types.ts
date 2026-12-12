export type Ring = "allocation" | "exposure" | "exitReady" | "habits";
/** The three rings every wallet has. Habits is a fourth, shown only while a habit rule is on. */
export type CoreRing = Exclude<Ring, "habits">;
export type DayStatus = "ok" | "breach" | "unknown";
export type CoreRuleKey = "maxSingleTokenPct" | "minUsdcPct" | "minTokenAgeDays" | "maxTop10Pct" | "maxExitCostPct";
export type HabitRuleKey = "maxSwapsPerWeek" | "maxTradeUsd" | "maxBuyAfterRisePct";
export type ExtraRuleKey = "maxTokenCount" | "maxLongTailPct" | "minSolReserve" | "minLiquidityUsd" | "maxAuthorityPct";
export type RuleKey = CoreRuleKey | HabitRuleKey | ExtraRuleKey;
/** Every rule beyond the original five is optional: absent or null means off. */
export type Rules = Record<CoreRuleKey, number | null> & Partial<Record<HabitRuleKey | ExtraRuleKey, number | null>>;

export type Exit =
  | { status: "ok"; fraction: number; outUsdc: number; costPct: number; priceImpactPct: number }
  | { status: "no_route"; fraction: number }
  | { status: "error"; fraction: number; message?: string };

export interface Holding {
  token: string;
  symbol: string | null;
  kind: "sol" | "stable" | "other" | string;
  balance: number;
  balanceRaw?: string;
  priceUsd: number | null;
  paperUsd: number;
  sharePct: number;
  priceStaleDays: number | null;
  exits: Exit[];
  indicators: null | {
    top10Pct: number | null;
    holderCount: number | null;
    mintAuthoritySet: boolean | null;
    freezeAuthoritySet: boolean | null;
    firstPoolCreatedAt: number | null;
  };
  facts: { ageDays?: number; top10Pct?: number | null; exitCostPct?: number | null };
  imageUrl?: string | null;
  /** last 14 daily closes, null when stale or flat */
  spark?: number[] | null;
  /** daily closes for about 60 days, oldest first; null when stale or flat */
  prices?: { ts: number; price: number }[] | null;
  /** percent moved since yesterday's close (00:00 UTC); null for stablecoins and tokens that did not trade yesterday */
  changePct?: number | null;
}

export interface RuleCheck {
  rule: RuleKey;
  ring: Ring;
  token?: string;
  status: DayStatus;
  value?: number;
  limit?: number | null;
  /** broken checks only: the same rule and token seven days earlier */
  weekAgo?: number;
}

export interface Observation {
  kind: string;
  token?: string;
  symbol?: string;
  rule?: string;
  values: Record<string, number>;
  text: string;
}

export interface WeekResult {
  startValueUsd: number;
  endValueUsd: number;
  inflowsUsd: number;
  outflowsUsd: number;
  performanceUsd: number;
  holdValueUsd: number;
  marketEffectUsd: number;
  tradingEffectNetUsd: number;
  executionCostUsd: number;
  tradingEffectBeforeCostsUsd: number;
  identityGapUsd: number;
  unpriced: { token: string; symbol: string | null; reason: string }[];
  excludedSwaps?: number;
}

export interface Week {
  startTs: number;
  endTs: number;
  result: WeekResult;
  pnl: { lockedInUsd: number; onPaperUsd: number; totalBeforeCostsUsd: number };
  swaps: number;
  flows: number;
  /** which tokens made the week; with `otherUsd`, less swap costs, they add up to the performance */
  movers: { rows: { token: string; symbol: string | null; imageUrl: string | null; usd: number; how: "price" | "bought" | "sold" | "traded" }[]; otherUsd: number };
}

export interface TimelineEvent {
  ts: number;
  type: "rule_broken" | "rule_back_within" | "swap" | "deposit" | "withdrawal" | string;
  rule?: RuleKey;
  token?: string;
  symbol?: string;
  tokenOut?: string;
  symbolOut?: string;
  values: Record<string, number>;
  evidenceTx: string[];
}

export interface Attribution {
  data: { prefix: string; label: string; url: string; plainText: string };
  quotes: { prefix: string; label: string; url: string; plainText: string };
  disclaimer: string;
}

export interface Review {
  address: string;
  generatedAt: string;
  rulesPreset: string;
  rules: Rules;
  now: {
    totalUsd: number;
    holdings: Holding[];
    unpriced: { token: string; symbol: string | null; balance: number; imageUrl?: string | null }[];
  };
  rings: { rings: Record<CoreRing, { keptDays: number; totalDays: number; unknownDays: number }> & { habits?: { keptDays: number; totalDays: number; unknownDays: number } }; kept: number; total: number };
  today: RuleCheck[];
  observations: Observation[];
  weeks: Week[];
  /** why each run of broken days began (absent on a review cached by an older version) */
  breaks?: Break[];
  /** dated rules: when first saved and what starts tomorrow; null when nothing was ever saved */
  ruleLock?: { since: string | null; pending: { from: string; rules: Rules } | null } | null;
  ruleHistories: { rule: RuleKey; days: DayStatus[]; breachDays: number; evaluatedDays: number }[];
  dayTs: number[];
  /** paper value at each entry of dayTs (the last is live) */
  dayValues?: number[];
  /** per rule, the day's worst value, null when unknown; aligned with dayTs */
  ruleSeries?: Partial<Record<RuleKey, (number | null)[]>>;
  suggestions: { rule: string; candidates: { limitPct: number; breachDays: number; ofDays: number }[]; currentLimitPct: number | null };
  events: TimelineEvent[];
  dataNotes: string[];
  attribution: Attribution;
  apiCalls: number;
}

export interface Narration {
  text: string;
  source: "claude" | "template";
  fallbackReason?: string;
}

export interface RuleChange {
  rule: RuleKey;
  token?: string;
  before: DayStatus;
  after: DayStatus;
  valueBefore?: number;
  valueAfter?: number;
  limit?: number | null;
}

export type Scenario =
  | {
      status: "ok";
      token: string;
      symbol: string | null;
      fraction: number;
      soldAmount: number;
      paperUsd: number;
      receiveUsdc: number;
      exitCostPct: number;
      priceImpactPct: number;
      shareBeforePct: number;
      shareAfterPct: number;
      ruleChanges: RuleChange[];
      note: string;
    }
  | { status: "no_route"; token: string; symbol: string | null; fraction: number; note?: string; message?: string }
  | { status: "unavailable"; message?: string; note?: string };

export interface SwapPreview {
  swapTransaction: string;
  simulation: { ok: boolean; error?: string | null; unitsConsumed?: number | null };
  quote?: unknown;
}

export interface RulesState {
  preset: string;
  params: Rules;
  /** a looser set that starts tomorrow (UTC), returned after saving */
  pending?: { from: string; rules: Rules } | null;
}

/** The words of the weekly email, as the server would send them. */
export interface WeeklySummary {
  headline: string;
  direction: "up" | "down" | "flat";
  worth: string;
  moved: string[];
  rules: string;
  started: string[];
  more: number;
}

/** The last time the person wrote their rules' fingerprint to Solana. */
export interface Commit {
  signature: string;
  hash: string;
  committedAt: number;
  /** true while the saved rules are still the committed ones */
  current: boolean;
}

/** Why a run of broken days began. "before" = already over when the history starts. */
export type Cause = "price" | "trade" | "transfer" | "mixed" | "rule" | "before";

export interface Break {
  rule: RuleKey;
  token?: string;
  symbol: string | null;
  ts: number;
  untilTs: number;
  open: boolean;
  cause: Cause | null;
  alsoTraded: boolean;
  txs: string[];
}
