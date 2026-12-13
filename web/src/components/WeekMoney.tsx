import { HOW, flowsLine, headline, topMovers } from "../money";
import { short, usd } from "../format";
import type { Review, Week } from "../types";
import { Token } from "./ui";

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
