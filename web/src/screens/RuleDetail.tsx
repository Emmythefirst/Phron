import { RuleBars } from "../components/RuleBars";
import { Credit, Disclaimer, Gate, Top } from "../components/ui";
import { RULE_LABEL, RULE_ORDER } from "../copy";
import { pct } from "../format";
import { ruleStreaks } from "../metrics";
import type { Review, RuleKey } from "../types";

export default function RuleDetail({ rule }: { rule: string }) {
  return <Gate wide>{(r) => ((RULE_ORDER as string[]).includes(rule) && r.rules[rule as RuleKey] != null ? <View r={r} rule={rule as RuleKey} /> : <Missing />)}</Gate>;
}

function Missing() {
  return (
    <>
      <Top back={{ to: "/rules", label: "Rules" }} />
      <main className="pad"><h1 className="h1">That rule is not switched on. <span className="dim">Turn it on from Rules to start counting it.</span></h1>
        <a className="btn btn-primary" style={{ marginTop: 20 }} href="#/rules">Open rules</a></main>
    </>
  );
}

function View({ r, rule }: { r: Review; rule: RuleKey }) {
  const meta = RULE_LABEL[rule];
  const limit = r.rules[rule]!;
  const s = ruleStreaks(r, rule);
  const days = r.ruleHistories.find((h) => h.rule === rule)?.days ?? [];
  const today = days[days.length - 1] ?? "unknown";
  const isMin = rule === "minUsdcPct" || rule === "minTokenAgeDays";
  const lim = `${isMin ? "at least" : "at most"} ${limit}${meta.unit === "%" ? "%" : " days"}`;
  const rate = s.checked >= 1 ? (s.kept / s.checked) * 100 : null;
  return (
    <>
      <Top back={{ to: "/rules", label: "Rules" }} />
      <main className="pad wide">
        <h1 className="h1 in">{meta.name}. <span className="dim">{today === "ok" ? "Kept today." : today === "breach" ? "Broken today." : "Not checked today."}</span></h1>
        <p className="lede2 in" style={{ ["--i" as string]: 1 }}>{meta.help}. Your limit is {lim}.</p>
        <div className="stats in" style={{ ["--i" as string]: 2 }}>
          <div className="stat"><div className="sl">Current streak</div><div className="sv"><span className="num">{s.current}</span> <span className="sv-of">{s.current === 1 ? "day" : "days"}</span></div><div className="ss">Clean days in a row, up to today</div></div>
          <div className="stat"><div className="sl">Best streak</div><div className="sv"><span className="num">{s.best}</span> <span className="sv-of">{s.best === 1 ? "day" : "days"}</span></div><div className="ss">{s.best === 0 ? "No clean day yet in this history" : "The longest run in this history"}</div></div>
          <div className="stat"><div className="sl">Kept</div><div className="sv"><span className="num">{s.kept}</span> <span className="sv-of">of {s.checked} days</span></div><div className="ss">{rate == null ? "No day has been checked" : `${pct(rate, 0)} of the days it was checked`}</div></div>
        </div>
        <section className="card in" style={{ ["--i" as string]: 3, marginTop: 16, padding: 20 }}>
          <RuleBars r={r} rule={rule} />
          {(rule === "maxTop10Pct" || rule === "maxExitCostPct") && <p className="cap" style={{ margin: "12px 0 0" }}>Holder and exit data are only known for days Phron saved a check, so earlier days stay empty.</p>}
        </section>
        <a className="btn btn-secondary auto" style={{ marginTop: 16 }} href="#/rules">Change this limit</a>
        <Credit show={["data"]} note="Prices, balances and holder data." />
        <Disclaimer />
      </main>
    </>
  );
}
