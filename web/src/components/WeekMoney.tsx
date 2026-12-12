import { exitSummary } from "../metrics";
import { HOW, flowsLine, headline, topMovers } from "../money";
import { short, usd } from "../format";
import type { Review, Week } from "../types";
import { Badge, Token } from "./ui";

const signed = (n: number) => usd(n, { sign: true, cents: true });
const tone = (n: number) => (n > 0.005 ? "var(--ok-ink)" : "var(--ink)");

export function MoneyHeadline({ week, latest }: { week: Week; latest: boolean }) {
  return (
    <h1 className="h1 statement in" style={{ ["--i" as string]: 0 }}>
      {headline(week.result.performanceUsd)} <span className="dim">{flowsLine(week, latest)}</span>
    </h1>
  );
}

function Line({ label, sub, value, strong }: { label: string; sub?: string; value: number; strong?: boolean }) {
  return (
    <div className="row" style={{ minHeight: sub ? 56 : 44 }}>
      <div className="grow1"><div className="rt" style={strong ? undefined : { fontWeight: 400 }}>{label}</div>{sub && <div className="rs">{sub}</div>}</div>
      <span className="num rt" style={{ color: tone(value), fontWeight: strong ? 600 : 500 }}>{signed(value)}</span>
    </div>
  );
}

/** Which tokens made the week. The list adds up to the headline: the biggest first, the rest folded, costs taken off. */
export function Movers({ r, week, latest }: { r: Review; week: Week; latest: boolean }) {
  const { rows, otherUsd } = week.movers;
  const { shown, restCount, restUsd } = topMovers(rows, 5);
  const costs = week.result.executionCostUsd;
  const unpriced = week.result.unpriced.map((u) => u.symbol ?? "an unknown token");
  const skipped = week.result.excludedSwaps ?? 0;
  return (
    <section className="in" style={{ ["--i" as string]: 1 }}>
      <h2 className="sec" style={{ marginBottom: 8 }}>What moved it</h2>
      <div className="panel">
        {shown.map((m) => {
          const held = r.now.holdings.find((h) => h.token === m.token);
          // a gain in something that cannot be sold is a gain on paper only, and has to say so
          const stuck = latest && held?.kind === "other" && held.exits.length > 0 && held.exits.every((e) => e.status === "no_route");
          const body = (
            <>
              <Token symbol={m.symbol} src={m.imageUrl} size={28} />
              <div className="grow1"><div className="rt">{m.symbol ?? short(m.token)}</div><div className="rs">{HOW[m.how]}{stuck ? ". On paper only: no sell route found" : ""}</div></div>
              <span className="num rt" style={{ color: tone(m.usd) }}>{signed(m.usd)}</span>
            </>
          );
          return latest && held ? <a key={m.token} className="row" href={`#/token/${m.token}`} style={{ minHeight: 56 }}>{body}</a> : <div key={m.token} className="row" style={{ minHeight: 56 }}>{body}</div>;
        })}
        {restCount > 0 && <Line label={`${restCount} others`} value={restUsd} />}
        {otherUsd !== 0 && <Line label="Tokens with no price" sub="From swapping them, so it cannot be put against a name" value={otherUsd} />}
        {Math.abs(costs) >= 0.005 && <Line label="Swap costs" sub="Fees and the gap to the market price" value={-costs} />}
        {rows.length === 0 && otherUsd === 0 ? <div className="row"><span className="rs">Nothing moved this week.</span></div> : <Line label="This week" value={week.result.performanceUsd} strong />}
      </div>
      {unpriced.length > 0 && <p className="cap" style={{ margin: "8px 0 0" }}>Left out, with no price for part of the week: {unpriced.slice(0, 3).join(", ")}{unpriced.length > 3 ? ` and ${unpriced.length - 3} more` : ""}.</p>}
      {skipped > 0 && <p className="cap" style={{ margin: "8px 0 0" }}>{skipped} {skipped === 1 ? "swap had" : "swaps had"} no price, so the split between tokens is rough.</p>}
    </section>
  );
}

/** The week against doing nothing. Hindsight, and labelled as such. */
export function MarketOrYou({ week }: { week: Week }) {
  const x = week.result;
  return (
    <section>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}><h2 className="sec">Market, or you?</h2><Badge tone="mute">Hindsight</Badge></div>
      <div className="panel">
        <Line label="If you had changed nothing" value={x.marketEffectUsd} />
        <Line label="Your trades, before costs" value={x.tradingEffectBeforeCostsUsd} />
        <Line label="Swap costs" value={-x.executionCostUsd} />
      </div>
      <p className="cap" style={{ margin: "8px 0 0" }}>{week.swaps === 0 ? "You made no swaps, so this week is price movement." : "Changing nothing means keeping what you started the week with."}</p>
    </section>
  );
}

/** The front of the app: what the week did to the money, before anything about rules. */
export function WeekMoney({ r }: { r: Review }) {
  const week = r.weeks[r.weeks.length - 1];
  if (!week) return null;
  const ex = exitSummary(r);
  const sold = `of ${usd(ex.paper)} on paper${ex.noRoute > 0 ? `. ${ex.noRoute} ${ex.noRoute === 1 ? "token has" : "tokens have"} no sell route` : ""}.`;
  // a week with no swaps and nothing moving needs no table of zeros
  const quiet = week.swaps === 0 && week.movers.rows.length === 0 && week.movers.otherUsd === 0;
  return (
    <>
      <MoneyHeadline week={week} latest />
      {quiet ? (
        <div className="panel in money-quiet" style={{ ["--i" as string]: 1 }}>
          <div className="row">
            <div className="grow1"><div className="rt">If you sold it all today: <span className="num">{usd(ex.exit)}</span></div><div className="rs">{sold}</div></div>
            <a className="btn btn-secondary btn-sm auto" href="#/digest">Read the weekly review</a>
          </div>
        </div>
      ) : (
        <div className="money">
          <Movers r={r} week={week} latest />
          <div className="money-side in" style={{ ["--i" as string]: 2 }}>
            <MarketOrYou week={week} />
            <section className="card" style={{ padding: "14px 16px" }}>
              <div className="rs">If you sold it all today</div>
              <div className="sv num">{usd(ex.exit)}</div>
              <div className="rs">{sold}</div>
            </section>
            <a className="btn btn-secondary" href="#/digest">Read the weekly review</a>
          </div>
        </div>
      )}
    </>
  );
}
