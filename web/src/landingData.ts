/* Real data from a public Solana wallet, captured from Phron's own API on 11 Dec 2026 (rings, limits, Jupiter quotes, one week of trades). Nothing here is invented. */
export type Day = "ok" | "breach" | "unknown";
export const SNAP = {
  "wallet": "2rtb…D7EE",
  "captured": "11 Dec 2026",
  "days": [
    "Sun",
    "Mon",
    "Tue",
    "Wed",
    "Thu",
    "Fri",
    "Today"
  ],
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
    "label": "Dec 4 to Dec 11",
    "start": 77.29,
    "end": 1390.98,
    "market": -0.2,
    "trades": 1393.93,
    "costs": 37.38,
    "net": 1356.36,
    "swaps": 21,
    "added": 20.82,
    "withdrawn": 63.48
  },
  "events": [
    {
      "day": 4,
      "text": "Swapped $221 of SOL for NOVA"
    },
    {
      "day": 5,
      "text": "Swapped $39 of USDC for GTA6"
    },
    {
      "day": 6,
      "text": "No route to sell Steve was found",
      "bad": true
    }
  ]
} as const;
