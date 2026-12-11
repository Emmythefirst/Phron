import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { go, type Route } from "../router";
import { useStore } from "../store";
import { cycleSeen, markCycleSeen, markTourDone, reviewCycle, TOUR, weekLine } from "../onboarding";

/** Screens where interrupting is fine. Never on connect, the landing page or the review itself. */
const QUIET_OK = new Set<Route["name"]>(["home", "portfolio", "insights", "rules", "rule", "you", "token", "options"]);

/** The two small modals that welcome a person: a first-run tour, and a once-a-weekend nudge to read the weekly review. */
export default function Prompts({ route }: { route: Route }) {
  const { address, review, load, tourOpen, startTour, endTour } = useStore();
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
  useEffect(() => { if (tourOpen) setStep(0); }, [tourOpen]);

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

  return (
    <>
      <Sheet open={tourOpen && !!address} onClose={finishTour} title={s.title} closeLabel="Skip tour">
        <div className="tour">
          <div className="tour-bar" role="img" aria-label={`Step ${step + 1} of ${TOUR.length}`}>
            {TOUR.map((_, i) => <i key={i} className={i <= step ? "on" : ""} />)}
          </div>
          <div className="tour-step" key={step}>
            <p className="tour-h">{s.line}</p>
            <p className="tour-p">{s.body}</p>
          </div>
          <div className="tour-foot">
            {step > 0 && <button className="btn btn-secondary" onClick={() => move(step - 1)}>Back</button>}
            <button className="btn btn-primary" onClick={() => (last ? finishTour() : move(step + 1))}>{last ? "Finish" : "Next"}</button>
          </div>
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
