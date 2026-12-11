import { describe, expect, it } from "vitest";
import { reviewCycle, TOUR } from "./onboarding";

const at = (iso: string) => Date.parse(iso);

describe("reviewCycle", () => {
  it("is due Saturday, Sunday and Monday, and they share one id", () => {
    const sat = reviewCycle(at("2026-12-12T09:00:00Z"));
    const sun = reviewCycle(at("2026-12-13T23:59:00Z"));
    const mon = reviewCycle(at("2026-12-14T00:00:00Z"));
    expect(sat).toEqual({ id: "2026-12-12", due: true });
    expect(sun).toEqual({ id: "2026-12-12", due: true });
    expect(mon).toEqual({ id: "2026-12-12", due: true });
  });
  it("is not due Tuesday to Friday", () => {
    for (const d of ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]) expect(reviewCycle(at(`${d}T12:00:00Z`)).due).toBe(false);
  });
  it("starts a new id the next Saturday", () => {
    expect(reviewCycle(at("2026-12-19T00:00:00Z"))).toEqual({ id: "2026-12-19", due: true });
  });
});

describe("tour", () => {
  it("walks Home, Portfolio, Insights and ends on Rules", () => {
    expect(TOUR.map((s) => s.to)).toEqual(["/home", "/portfolio", "/insights", "/rules"]);
  });
});
