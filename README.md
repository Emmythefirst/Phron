# Phron

**What your Solana wallet did this week, and whether you kept to your own rules.**

Phron is for casual holders who own a few long-tail tokens and have no idea how last week actually went. Paste an address, set limits for size, cash and exit cost, and Phron checks the wallet every day and writes one calm review a week. It shows what your holdings gained or lost and which tokens moved it, how your trades compare with simply holding (labelled as hindsight), whether you kept to your own rules, and what each way out would cost. It never says what to buy or sell.

Built for the **CoinGecko x Superteam "Long Tail" hackathon**, Consumer Apps track.

**Live app:** https://phron-production.up.railway.app

**Demo video:** https://www.loom.com/share/393e6ebda17a46629dd1a4f77c4f0d4c

| Overview: the week's money and which tokens moved it | Weekly review: what was added, what was gained or lost, what moved it |
| --- | --- |
| ![Overview](docs/screenshots/1-overview.png) | ![Weekly review](docs/screenshots/2-weekly-review.png) |

| Portfolio: paper value against what it would sell for | Options: what a sell costs, checked against your rules |
| --- | --- |
| ![Portfolio](docs/screenshots/3-portfolio.png) | ![Options](docs/screenshots/4-options.png) |

## What it does

- **The week's money, first.** What your holdings gained or lost in the last seven days, with deposits and withdrawals kept out of it, and a per-token list that adds up to that figure: bought, sold, or just a price move. A gain in a token with no sell route is marked as on paper only.
- **Checked against the chain.** Swap amounts come from the wallet's transfers rather than the trade list alone, because a routed trade can be listed as only one of its hops.
- **Rule rings.** Three rings, one segment per day: *Allocation* (largest single token, stablecoin floor), *Exposure* (token age, top-10 holder share) and *Exit-ready* (what it costs to sell a whole position). Days Phron cannot check stay grey. An unknown is never counted as a breach.
- **Thirteen rules, all yours to switch on.** Beyond the original five: the most long-tail tokens you hold and their total share, a SOL reserve for fees, a minimum pool liquidity, and a cap on wallet share in tokens whose creator can still mint or freeze. Each is an observed fact checked against your own limit, never a safety rating. Rules that need today's token facts (liquidity, creator control, exit cost) are unknown for earlier days rather than guessed.
- **Price or you?** For each broken rule Phron replays the day it started three ways (doing nothing, only the swaps, only the transfers) and says which one broke it: a price move, your trade, a transfer, or both.
- **Room before a limit.** For rules still kept, how close they are, and for share limits the price rise that would break them with everything else flat. It is arithmetic on today's holdings, not a forecast.
- **Rules that cannot be bent after the fact.** Saved rules carry dates. Tightening applies at once, loosening starts the next UTC day, and every past day is scored with the rules in force then.
- **"Can I sell this?"** Every token gets Jupiter quotes at 25%, 50% and 100% of the position. When there is no route, Phron says so and treats the paper value as not exit value. A token that has not traded for years is flagged as a stale price.
- **A weekly review that adds up.** Start value, deposits, and holdings reach today's total, with the identity checked in tests. Trading is split into "if you had changed nothing", "your trades before costs" and swap costs, and labelled hindsight. Locked-in and on-paper results are shown separately.
- **Options, not advice.** For a rule breach Phron shows trim, sell half and sell all, each with the quote, the exit cost and which rules would change. If you choose one, the server builds an unsigned Jupiter swap, simulates it, and your own wallet approves it. Leaving it as it is is always an option.
- **Plain-words summary.** Claude Haiku rewrites the already-calculated numbers into a few sentences. The text is rejected and replaced by a deterministic template if it contains any number that is not in the verified facts, or advice words such as "should", "safe" or "recommend".
- **Email.** A weekly review that leads with what your holdings did and what moved it, then rule-days and what started each break, sent from a Gmail account or through Resend. Rule-break alerts are off unless you turn them on, and never more than one a day.
- **Habit rules.** Three optional rules that look at what you do, not what you hold: a cap on swaps in any seven days, a cap on the size of a single swap, and no buying a token that jumped the day before. They add a fourth ring, *Habits*. Days whose window reaches back past the history Phron has stay unknown.
- **Your history, not just today.** A scrubber and calendar let you look back over eight weeks, tap any day to see how each rule did, and play the weeks back. Insights turns the history into a weekly reflection, a weekday pattern and your strongest and weakest rule, all plain arithmetic with no AI guesswork.
- **Rule library.** Add any rule from the library. Rest the pointer on a rule and a short card says why it exists.
- **A shareable week.** A tall card with your rule-days kept and each ring day by day, with no balances and no address.
- **Charts.** Paper value over time with an "if you sold it all today" marker, and a price chart for each token that is trading now. A token that has not traded for a week is valued at its last traded price and never charted.
- **Light and dark.** Follows your device, or choose. It applies everywhere, the home page included.
- **A weekly review in the same order.** The money and what moved it, a short written note from verified numbers, the comparison with doing nothing, then your rules.
- **Calmer lists.** Repeated issues fold into one line, small balances can be hidden, and each token shows its move since yesterday's close.
- **A short first-run tour.** After a first connect, four steps walk through Home, Portfolio, Insights and Rules. Skip it any time, replay it from You.
- **A weekend nudge.** From Saturday to Monday, once a weekend, Phron offers to open that week's review.

## How the CoinGecko API is used

Phron runs on the CoinGecko **Pro API** (Analyst plan, `https://pro-api.coingecko.com/api/v3`, header `x-cg-pro-api-key`). The key stays on the server and is never sent to the browser. Everything below is wallet-level or token-level onchain data for Solana.

| Endpoint | What Phron uses it for |
| --- | --- |
| `GET /onchain/wallets/{address}/balances?networks=solana` | Current holdings, prices and USD values. |
| `GET /onchain/networks/solana/wallets/{address}/transfers` | Deposits and withdrawals, so they are not counted as performance. Also used to rebuild past balances (balances are current-only, so Phron replays transfers backward from today to each UTC midnight). |
| `GET /onchain/networks/solana/wallets/{address}/trades` | Which transactions were swaps, and the price of each token at the fill. The amounts come from the transfers of the same transaction, which include every hop and app fee. |
| `GET /onchain/networks/solana/tokens/{mint}/ohlcv/day` | Daily closes for weekly start and end values. Uses `include_inactive_source=true` so tokens whose pools have gone quiet still get their last known price. |
| `GET /onchain/networks/solana/tokens/{mint}/ohlcv/minute` and `GET /coins/solana/market_chart/range` | The price at the minute money was sent in or out, so a day's price is not read as a gain or a loss. |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Top-10 holder share, holder count, mint and freeze authority, for the Exposure ring. |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Pool creation time, for token age. |
| `GET /simple/price` | The USDC rate, so values can be shown in another currency. |
| `GET /onchain/networks/solana/tokens/multi/{addresses}` | Token logos for every holding in one request (up to 30 tokens). Only CoinGecko's own image hosts are accepted. |
| `GET /coins/solana/market_chart` | SOL's daily prices, past and present (the wrapped-SOL pool has only a few days of candles). |

Notes from using it for real:

- Wallet history windows are at most 30 days, so Phron pages through 29-day windows.
- Unpriced tokens come back with no price, name or symbol. Phron lists them and leaves them out of every total instead of guessing.
- Onchain prices are USD only. Fiat display converts with the USDC rate.
- Every screen that shows CoinGecko data carries **"Powered by CoinGecko API"** linked to the API page with a `utm_source=phron` tag, following CoinGecko's attribution guide. Exit quotes are credited to Jupiter, not CoinGecko.

## How Solana is used

- **Wallet data.** Everything is read from a public Solana address. No signing is needed to look around.
- **Sign-in with Solana.** Saving rules, an email address or tracking a wallet requires a signed message. The server issues a single-use nonce, verifies the ed25519 signature (`tweetnacl`) against the address, and returns an HMAC-signed 7-day session. Reading stays open by address. Only a wallet that signed in is stored.
- **Exit quotes.** Jupiter's quote API prices a sell at each size. "No route" is handled as a first-class result.
- **Swaps.** For a chosen option the server asks Jupiter to build the swap, gets back an **unsigned** versioned transaction, and dry-runs it with `simulateTransaction` on a Solana RPC (`@solana/web3.js`). The browser then asks the user's wallet (Phantom, Solflare or Backpack) to `signAndSendTransaction`. Phron never holds a key and cannot move funds.
- **A committed rulebook.** A signed-in person can write a SHA-256 fingerprint of their rules to Solana in a Memo (`phron:rules:v1:<hash>`), signed and paid by their own wallet. The server builds the unsigned transaction, then reads it back from the chain and records it only if it succeeded, was signed by that wallet and carries the hash of the rules saved at that moment. Anyone can recompute the hash from the rules. It proves what the wallet committed to and when, not how well the rules were kept, and no limit is written on chain.

## Run it locally

You need Node 22+, Docker (for Postgres) and a CoinGecko Pro API key.

```bash
# 1. Postgres
docker run -d --name phron-db -e POSTGRES_USER=phron -e POSTGRES_PASSWORD=phron \
  -e POSTGRES_DB=phron -p 5432:5432 postgres:16-alpine

# 2. Configure. The server reads server/.env
cp .env.example server/.env
#    then fill in COINGECKO_API_KEY and SESSION_SECRET (any long random string).
#    ANTHROPIC_API_KEY and the email settings are optional (see below).

# 3. API on http://localhost:8787
cd server && npm install && npm run dev

# 4. Web on http://localhost:5173 (proxies /api to the server)
cd web && npm install && npm run dev
```

For a single process, run `npm run build` in `web/` and then `npm start` in `server/`. The server serves `web/dist` itself.

Without `ANTHROPIC_API_KEY` the weekly summary uses the deterministic template. Email has two senders. The first needs no domain: [`server/mail-relay.gs`](server/mail-relay.gs) is a small Google Apps Script that sends from a Gmail account (about 100 recipients a day); set `MAIL_RELAY_URL` and `MAIL_RELAY_SECRET`. The second is Resend (`RESEND_API_KEY`), whose shared sender only reaches the account owner until you verify a domain and set `EMAIL_FROM`. With neither set, emails are stored in the `outbox` table as dry runs.

All variables are documented in [`.env.example`](.env.example). **Never commit a real key.** `.env` files are git-ignored.

### Tests

```bash
cd server
npm test           # unit tests: engine math, rules, number checks, auth, narration guard
npm run typecheck
BASE=http://localhost:8787 ADMIN_TOKEN=... npm run e2e   # against a running server (DISABLE_SCHEDULER=1)
cd ../web && npm run typecheck
```

## Deploy

One service serves both the API and the web app. The `Dockerfile` builds them, and `railway.json` points Railway at it, with `/api/health` as the health check.

1. Create a Railway project from this repository and add a PostgreSQL database to it.
2. On the app service, set `COINGECKO_API_KEY`, `DATABASE_URL` (reference the database service), `SESSION_SECRET` (a new long random string) and `APP_URL` (the public address). `ANTHROPIC_API_KEY` and the email settings are optional.
3. Generate a public domain.

Run a single instance: the daily and weekly jobs run inside the server.

## How it is built

```
server/   Express 5 + TypeScript (tsx), Postgres
  src/engine     pure math: week reconstruction, hold-vs-trade split, rules, insights
  src/data       CoinGecko client, wallet/price/token data, Jupiter, DNS-resilient fetch
  src/review.ts  assembles the full review for one wallet
  src/options.ts live exit scenarios and unsigned swap preview + simulation
  src/narration.ts  Haiku rewrite with number and wording guards, template fallback
  src/auth.ts, store.ts, persist.ts, jobs.ts, email.ts   sign-in, storage, daily/weekly jobs, mail
web/      React 19 + Vite + TypeScript, hash-routed, no UI framework
```

The week maths, in one line each: performance = end value − start value − net flows; hold value = start balances at end prices; market effect = hold − start, plus the price movement of tokens sent in or out during the week; trading effect = performance − market effect (zero in a week with no swaps); swap cost = Σ(value in − value out), counted only when both sides are priced at the moment of the trade. The identity gap is asserted to be about zero for every week.

## Privacy

Reading a wallet needs only its public address. Phron stores data only for wallets that sign in: saved rules, daily rule checks, an optional email, and the reports it sent. **Delete everything Phron stores about me** on the You tab removes it all in one step.

Token logos load straight from CoinGecko's image servers, with no referrer sent, so CoinGecko sees your browser fetch them. If a logo is missing or fails, Phron shows the token's initial instead.

## Known limits

- Past-day exposure and exit-ready checks are unknown until Phron has saved daily snapshots, except token age. Those days stay grey.
- A token that has not traded for over a week has no live market price, so Phron values it at the last price it traded at, today and in every past week, and says so in the review. Its value is a stale mark, not money you can take out.
- Why a rule broke can only be told when balances and prices are enough to replay the day. Rules about holder share, exit cost, pool size and creator control get no cause.
- Days before your first save are scored with the first rules you saved.
- Tokens with no price are excluded from totals and listed.
- Exit cost is measured against CoinGecko's price using a Jupiter quote at the moment you look. It is an estimate and excludes network fees.
- The swap flow builds and simulates a real transaction. Signing and sending is left to your wallet.

## Not financial advice

Phron reports on your own wallet against your own rules. It does not recommend trades, rate tokens as safe, or predict prices.

Data: [Powered by CoinGecko API](https://www.coingecko.com/en/api/?utm_source=phron&utm_medium=referral). Swap quotes from [Jupiter](https://jup.ag).
