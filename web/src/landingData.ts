/* Real data from a public Solana wallet, captured from Phron's own API on 11 Dec 2026 (rings, limits, Jupiter quotes). The week's money was recomputed on 12 Dec after
   fixing a calculation that counted deposits as gains. Nothing here is invented. */
export type Day = "ok" | "breach" | "unknown";
export const SNAP = {
  "wallet": "2rtb…D7EE",
  "captured": "11 Dec 2026",
  "days": ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Today"],
  "rings": {
    "allocation": [
      "breach",
      "breach",
      "breach",
      "breach",
      "breach",
      "breach",
      "breach"
    ],
    "exposure": [
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "ok",
      "breach"
    ],
    "exitReady": [
      "unknown",
      "unknown",
      "unknown",
      "unknown",
      "unknown",
      "unknown",
      "breach"
    ]
  },
  "rules": {
    "maxSingleTokenPct": 20,
    "minUsdcPct": 5,
    "minTokenAgeDays": 7,
    "maxTop10Pct": 50,
    "maxExitCostPct": 5
  },
  "top": {
    "symbol": "GTA6",
    "sharePct": 98.6,
    "usd": 814.51
  },
  "needs": [
    { "title": "GTA6 is 98.6% of your wallet", "sub": "Your limit is 20%", "ring": "Allocation", "tone": "bad" },
    { "title": "Steve top-10 holders own 97%", "sub": "Your limit is 50%. An observed fact, not a rating", "ring": "Exposure", "tone": "warn" },
    { "title": "No route to sell Steve was found", "sub": "Paper value is not exit value", "ring": "Exit-ready", "tone": "warn" }
  ],
  "worth": 825.82,
  "limits": [
    {
      "limit": 10,
      "broken": 57,
      "of": 57
    },
    {
      "limit": 20,
      "broken": 57,
      "of": 57
    },
    {
      "limit": 35,
      "broken": 2,
      "of": 57
    },
    {
      "limit": 50,
      "broken": 2,
      "of": 57
    }
  ],
  "exits": [
    {
      "fraction": 0.25,
      "paper": 203.63,
      "receive": 203.21,
      "cost": 0.21
    },
    {
      "fraction": 0.5,
      "paper": 407.26,
      "receive": 404.63,
      "cost": 0.65
    },
    {
      "fraction": 1,
      "paper": 814.51,
      "receive": 802.08,
      "cost": 1.53
    }
  ],
  "scenarios": {
    "trim": {
      "fraction": 0.81,
      "paper": 659.76,
      "receive": 652.61,
      "cost": 1.08,
      "impact": 3.6,
      "shareBefore": 98.6,
      "shareAfter": 18.9,
      "changes": [
        [
          "maxSingleTokenPct",
          "breach",
          "ok"
        ],
        [
          "minUsdcPct",
          "breach",
          "ok"
        ]
      ]
    },
    "half": {
      "fraction": 0.5,
      "paper": 407.26,
      "receive": 404.63,
      "cost": 0.65,
      "impact": 2.49,
      "shareBefore": 98.6,
      "shareAfter": 49.5,
      "changes": [
        [
          "minUsdcPct",
          "breach",
          "ok"
        ]
      ]
    },
    "all": {
      "fraction": 1.0,
      "paper": 814.51,
      "receive": 802.08,
      "cost": 1.53,
      "impact": 3.36,
      "shareBefore": 98.6,
      "shareAfter": 0,
      "changes": [
        [
          "minUsdcPct",
          "breach",
          "ok"
        ]
      ]
    }
  },
  "week": {
    "label": "Dec 4 to Dec 10",
    "start": 80.75,
    "end": 1391.91,
    "market": -0.44,
    "trades": 26.42,
    "costs": 43.62,
    "net": -17.64,
    "swaps": 21,
    "added": 1706.15,
    "withdrawn": 377.35
  },
  "events": [
    {
      "day": 5,
      "text": "Swapped $224 of USDC for NOVA"
    },
    {
      "day": 6,
      "text": "Swapped $39 of USDC for GTA6"
    },
    {
      "day": 6,
      "text": "No route to sell Steve was found",
      "bad": true
    }
  ]
} as const;
