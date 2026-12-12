import { useRef, useState } from "react";
import { RING_COLOR, RING_NAME } from "../format";
import { SNAP, type Day } from "../landingData";
import { still, useScrollFrame } from "../landingMotion";
import type { CoreRing } from "../types";

const RINGS: CoreRing[] = ["allocation", "exposure", "exitReady"];
const RADIUS: Record<CoreRing, number> = { allocation: 62, exposure: 48, exitReady: 34 };
const ASKS: Record<CoreRing, string> = {
  allocation: "Is too much of it in one thing?",
  exposure: "What is it actually made of?",
  exitReady: "Could you get out today?",
};

function count(k: CoreRing) {
  const days = SNAP.rings[k] as readonly Day[];
  const known = days.filter((d) => d !== "unknown").length;
  return `${days.filter((d) => d === "ok").length} of ${known} ${known === 1 ? "day" : "days"} kept`;
}

/**
 * The three rings held apart and turning, each read in turn as you scroll.
 * Real data from the example wallet, the same days as the hero.
 */
export function RingStack() {
  const section = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0); // -1 = all three together

  useScrollFrame(() => {
    const s = section.current;
    if (!s) return;
    const run = s.offsetHeight - window.innerHeight;
    if (still() || run <= 0) { setActive(-1); return; }
    const p = Math.max(0, Math.min(0.999, -s.getBoundingClientRect().top / run));
    setActive(Math.floor(p * 3));
  });

  return (
    <section ref={section} className="stack-sec" aria-label="The three rings">
      <div className="stack-pin">
        <div className="wrap stack-grid">
          <div>
            <h2 className="h2l">Three rings. <span className="dim">Three questions about one week.</span></h2>
            <ul className="stack-list">
              {RINGS.map((k, i) => (
                <li key={k} className={active === -1 || active === i ? "on" : ""}>
                  <i style={{ background: RING_COLOR[k] }} />
                  <div>
                    <div className="stack-ask">{ASKS[k]}</div>
                    <div className="stack-meta">{RING_NAME[k]} · <span className="num">{count(k)}</span></div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="stack-scene" aria-hidden="true">
            <div className="stack3d">
              {RINGS.map((ring, ri) => (
                <div key={ring} className={active === -1 || active === ri ? "layer on" : "layer"}>
                  <svg viewBox="0 0 148 148">
                    <circle className="plate" cx="74" cy="74" r={RADIUS[ring]} />
                    {(SNAP.rings[ring] as readonly Day[]).map((d, i) => (
                      <circle key={i} cx="74" cy="74" r={RADIUS[ring]} fill="none" pathLength={70} strokeDasharray="8.6 61.4" strokeDashoffset={-10 * i} transform="rotate(-90 74 74)" strokeWidth={d === "unknown" ? 3 : 9}
                        style={{ stroke: d === "ok" ? RING_COLOR[ring] : d === "breach" ? "var(--breach)" : "var(--line2)" }} />
                    ))}
                  </svg>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
