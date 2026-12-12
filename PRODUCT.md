# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Casual Solana holders: people with a handful of tokens who trade occasionally and want a calm weekly read on whether their wallet kept to the rules they set for themselves. Not professional traders and not developers. They open it on desktop first, and on a phone from the weekly email. (Primary user confirmed by the owner, 2026-12-11.)

## Product Purpose
Phron is a weekly wallet check-up. It reports, in this order: what the week did to the money and which tokens moved it, what each decision was worth against simply holding (always labelled as hindsight), how well the wallet kept to the person's own rules (size of any one token, cash floor, token age, holder concentration, exit cost), and the options for anything that slipped, with real exit quotes. The week's money leads; the rules come second (decided by the owner, 2026-12-12). It never says what to buy or sell. Success is a person who understands their last week in plain words and can decide for themselves. Built for the CoinGecko x Superteam "Long Tail" hackathon, Consumer Apps track (deadline 15 Dec 2026, 23:59 UTC).

## Positioning
The rules are the person's, not Phron's. Every figure traces to a wallet's own trades and balances, paper value is kept separate from what could actually be sold (a token with no sell route is shown as exactly that), and hold-vs-trade attribution is labelled as hindsight. A neighbouring portfolio tracker could not truthfully claim "never tells you what to do" while ranking or scoring tokens.

## Operating Context
Public wallet addresses are read through the CoinGecko Pro API (balances, trades, transfers, token info, holders, OHLCV). Exit quotes come from Jupiter. Reading needs no sign-in; saving rules, email settings and swaps need the owner to sign a message with their own wallet (sign-in with Solana). A weekly review is emailed through Resend. Narration of verified facts is written by Claude Haiku and checked against the numbers, with a plain template fallback. Desktop is the primary surface; mobile web works.

## Capabilities and Constraints
- Rings: three concentric rings (Allocation, Exposure, Exit-ready), one segment per day for the last 7 days. Days with no data are shown as unknown and are never counted as breaches.
- Screens: Today, Holdings, Token, Options, Timeline, Rules, Email, weekly Digest, plus a landing page.
- Never recommends a trade, scores a token as safe or unsafe, or predicts price. Observed facts are shown against the person's own limits.
- Constraints: the CoinGecko key stays server-side; every CoinGecko-sourced figure needs visible attribution ("Powered by CoinGecko API" linked to coingecko.com/en/api), and Jupiter is credited for swap quotes; no implied partnership with either.
- Known limits: past-day exposure and exit checks stay unknown until daily snapshots accumulate; "worth now" uses a live price while past days use the last candle, so stale tokens can differ; no real swap has been signed end to end yet; the Resend sandbox only delivers to the account owner until a domain is verified.
- Undecided: hosting and the live demo URL; the demo video.

## Brand Commitments
Name: Phron (renamed from Stride on 2026-12-10). Calm, plain copy that speaks to the person: "your rules", "your wallet". Wordmark is a rounded square with a "P". Voice is short sentences, no hype, no emoji. A banned-patterns list lives in CLAUDE.md and applies to every UI session.

## Evidence on Hand
- A public wallet whose recorded week is the labelled example on the landing page. There is no sample wallet to open: people check their own.
- Screenshots in `docs/screenshots/`.
- A design canvas the owner made (Inter and Geist Mono, ink #111, blue #0070E0), referenced in `progress.md`, which is local only.
- Absent, and not to be fabricated: testimonials, user counts, pricing, benchmarks, a live deployment, a demo video.

## Product Principles
1. The person's rules lead. Phron measures against their limits and never substitutes its own.
2. Say what is known, and say what is not. Unknown days stay unknown; a paper value with no exit is not money.
3. Hindsight is labelled as hindsight. No score, no verdict on a decision.
4. Plain words and real numbers. Short copy, no jargon, nothing invented to fill space.
5. Nothing moves without the owner. Reading is free; any signing is the owner's own wallet, on their approval.

## Accessibility & Inclusion
Target: WCAG 2.2 AA. In practice: 4.5:1 text contrast, visible keyboard focus, 40px or larger hit areas on interactive elements, reduced-motion respected (movement removed, opacity cues kept), numbers in tabular figures, status never conveyed by colour alone. (Standard confirmed by the owner, 2026-12-11.)
