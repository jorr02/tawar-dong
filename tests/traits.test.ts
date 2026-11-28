import { describe, expect, it } from "vitest";
import { computeDynamicFloor, computeMaxStep, createRound, planTurn } from "@/lib/engine/engine";
import { MAGHRIB_START, MAGHRIB_TIME, timeFactor } from "@/lib/engine/traits/maghrib-clock";
import { buSiti } from "@/lib/sellers/bu-siti";
import { withState } from "./helpers";

describe("maghrib_clock (Bu Siti)", () => {
  it("starts the clock at 16:30 and adds 6 minutes per turn", () => {
    const s = createRound(buSiti);
    expect(s.clockMinutes).toBe(MAGHRIB_START);
    const { state } = planTurn(s, buSiti, { message: "halo bu", action: "message" });
    expect(state.clockMinutes).toBe(MAGHRIB_START + 6);
  });

  it("timeFactor goes from 1 at 16:30 to 0 at 18:00", () => {
    expect(timeFactor(MAGHRIB_START)).toBe(1);
    expect(timeFactor(MAGHRIB_TIME)).toBe(0);
    expect(timeFactor(MAGHRIB_TIME + 30)).toBe(0);
  });

  it("lowers the dynamic floor as maghrib approaches", () => {
    const early = withState(createRound(buSiti), { clockMinutes: MAGHRIB_START, mood: 50 });
    const mid = withState(early, { clockMinutes: 17 * 60 + 15 });
    const late = withState(early, { clockMinutes: 17 * 60 + 54 });
    const fEarly = computeDynamicFloor(early, buSiti);
    const fMid = computeDynamicFloor(mid, buSiti);
    const fLate = computeDynamicFloor(late, buSiti);
    expect(fEarly).toBeGreaterThan(fMid);
    expect(fMid).toBeGreaterThan(fLate);
    expect(fLate).toBeGreaterThanOrEqual(buSiti.baseFloor);
    expect(computeDynamicFloor(withState(early, { clockMinutes: MAGHRIB_TIME }), buSiti)).toBe(buSiti.baseFloor);
  });

  it("makes bigger concessions late in the afternoon", () => {
    const early = withState(createRound(buSiti), { clockMinutes: MAGHRIB_START });
    const late = withState(early, { clockMinutes: 17 * 60 + 50 });
    expect(computeMaxStep(late, buSiti)).toBeGreaterThan(computeMaxStep(early, buSiti));
  });

  it("becomes eager after 17:30: accepts any offer at the floor", () => {
    const s = withState(createRound(buSiti), { clockMinutes: 17 * 60 + 30, mood: 50, patience: 8, currentAsk: 300_000 });
    // planTurn advances the clock first, so compute the floor at 17:36.
    const floor = computeDynamicFloor(withState(s, { clockMinutes: 17 * 60 + 36 }), buSiti);
    const { plan } = planTurn(s, buSiti, { message: "", action: "offer", offer: floor });
    expect(plan.decision).toMatchObject({ kind: "deal", price: floor });
  });

  it("at 18:00 she packs up: last chance at baseFloor, otherwise no deal", () => {
    const s = withState(createRound(buSiti), { clockMinutes: MAGHRIB_TIME - 6, currentAsk: 250_000, patience: 8 });
    const accept = planTurn(s, buSiti, { message: "", action: "offer", offer: buSiti.baseFloor });
    expect(accept.plan.decision).toMatchObject({ kind: "deal", price: buSiti.baseFloor, reason: "final_offer" });
    const reject = planTurn(s, buSiti, { message: "", action: "offer", offer: buSiti.baseFloor - 10_000 });
    expect(reject.plan.decision).toEqual({ kind: "end", reason: "maghrib" });
  });
});
