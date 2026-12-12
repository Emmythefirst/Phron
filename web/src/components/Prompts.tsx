import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { go, type Route } from "../router";
import { useStore } from "../store";
import { cycleSeen, markCycleSeen, markTourDone, reviewCycle, TOUR, weekLine } from "../onboarding";
import { api } from "../api";
import type { Rules } from "../types";

/** One line a person can choose by. */
const describe = (p: Rules) => [
  `No token above ${p.maxSingleTokenPct}%`,
  p.minUsdcPct ? `${p.minUsdcPct}% kept in stablecoins` : "no stablecoin floor",
  `selling costs under ${p.maxExitCostPct}%`,
].join(", ");

/** Screens where interrupting is fine. Never on connect, the landing page or the review itself. */
const QUIET_OK = new Set<Route["name"]>(["home", "portfolio", "insights", "rules", "rule", "you", "token", "options"]);

/** The two small modals that welcome a person: a first-run tour, and a once-a-weekend nudge to read the weekly review. */
export default function Prompts({ route }: { route: Route }) {
  const { address, review, load, tourOpen, startTour, endTour, isOwner, previewPreset } = useStore();
  // a new person chooses how strict to be before looking around, so the first screen already means something
  const [presets, setPresets] = useState<Record<string, Rules> | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [choice, setChoice] = useState("balanced");
  const [step, setStep] = useState(0);
  const [weekOpen, setWeekOpen] = useState(false);
  const shown = useRef<string | null>(null);

  // ?tour=1 replays the tour from a link (You has a button for it too)
  useEffect(() => {
    if (!address || !new URLSearchParams(window.location.search).get("tour")) return;
    const u = new URL(window.location.href); u.searchParams.delete("tour");
    window.history.replaceState(null, "", u.pathname + u.search + u.hash);
    startTour();
  }, [address, startTour]);
  useEffect(() => {
    if (!tourOpen) return;
    setStep(0);
    setChoice("balanced");
    setChoosing(!isOwner); // someone signed in already has their own rules
    if (!isOwner) api.presets().then(setPresets).catch(() => setChoosing(false));
  }, [tourOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishTour = useCallback(() => {
    markTourDone();
    // a first run that lands on a weekend should not stack the weekly prompt straight after the tour
    if (address) markCycleSeen(address, reviewCycle(Date.now()).id);
    endTour();
  }, [address, endTour]);

  const move = (to: number) => { setStep(to); go(TOUR[to].to); };

  // The weekly prompt: from Saturday to Monday, once per weekend and wallet, after a fresh review with a week in it.
  const fresh = load.status === "ready" && !load.stale ? load.data : null;
  const ready = !!address && !!fresh && fresh.weeks.length > 0 && QUIET_OK.has(route.name) && !tourOpen;
  useEffect(() => {
    if (!ready || !address) return;
    const force = import.meta.env.DEV && new URLSearchParams(window.location.search).has("weekprompt"); // dev replay
    const c = reviewCycle(Date.now());
    const key = `${address}:${c.id}`;
    if (shown.current === key) return;
    if (!force && !(c.due && cycleSeen(address) !== c.id)) return;
    const t = window.setTimeout(() => { shown.current = key; markCycleSeen(address, c.id); setWeekOpen(true); }, 900);
    return () => window.clearTimeout(t);
  }, [ready, address]);

  const line = review ? weekLine(review) : null;
  const s = TOUR[step];
  const last = step === TOUR.length - 1;
  const extra = isOwner ? 0 : 1; // the choosing step
  const at = choosing ? 0 : step + extra;
  const total = TOUR.length + extra;
  const pick = () => { previewPreset(choice); setChoosing(false); go(TOUR[0].to); };

  return (
    <>
      <Sheet open={tourOpen && !!address} onClose={finishTour} title={choosing ? "How strict should Phron be?" : s.title} closeLabel="Skip tour">
        <div className="tour">
          <div className="tour-bar" role="img" aria-label={`Step ${at + 1} of ${total}`}>
            {Array.from({ length: total }, (_, i) => <i key={i} className={i <= at ? "on" : ""} />)}
          </div>
          {choosing ? (
            <>
              <div className="picks" role="radiogroup" aria-label="Starting rules">
                {presets ? Object.entries(presets).map(([name, p]) => (
                  <button key={name} type="button" role="radio" aria-checked={choice === name} className={choice === name ? "pick on" : "pick"} onClick={() => setChoice(name)}>
                    <b style={{ textTransform: "capitalize" }}>{name}</b>
                    <span>{describe(p)}</span>
                  </button>
                )) : <p className="tour-p">Loading the choices…</p>}
              </div>
              <p className="cap" style={{ margin: 0 }}>This only previews. Save it on Rules to keep it, or change any number there.</p>
              <div className="tour-foot"><button className="btn btn-primary" disabled={!presets} onClick={pick}>Continue</button></div>
            </>
          ) : (
            <>
              <div className="tour-step" key={step}>
                <p className="tour-h">{s.line}</p>
                <p className="tour-p">{s.body}</p>
                {step === 0 && review && weekLine(review) && <p className="tour-score">{weekLine(review)}</p>}
              </div>
              <div className="tour-foot">
                {step > 0 && <button className="btn btn-secondary" onClick={() => move(step - 1)}>Back</button>}
                <button className="btn btn-primary" onClick={() => (last ? finishTour() : move(step + 1))}>{last ? "Finish" : "Next"}</button>
              </div>
            </>
          )}
        </div>
      </Sheet>

      <Sheet open={weekOpen && !tourOpen} onClose={() => setWeekOpen(false)} title="Review your week">
        <div className="tour">
          <div className="tour-step">
            <p className="tour-h">{line ?? "Your week is ready."}</p>
            <p className="tour-p">See what moved, which rules held and how your holdings did. It takes a minute.</p>
          </div>
          <div className="tour-foot">
            <button className="btn btn-secondary" onClick={() => setWeekOpen(false)}>Not now</button>
            <button className="btn btn-primary" onClick={() => { setWeekOpen(false); go("/digest"); }}>Open the weekly review</button>
          </div>
        </div>
      </Sheet>
    </>
  );
}
