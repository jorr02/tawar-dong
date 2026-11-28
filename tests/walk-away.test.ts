import { describe, expect, it } from "vitest";
import { computeDynamicFloor, createRound, planTurn, resolveTurn } from "@/lib/engine/engine";
import { llm, plainSeller, withState } from "./helpers";

describe("walk-away (🚶 Pura-pura pergi)", () => {
  it("calls the player back when mood is high enough and the last offer is close to the floor", () => {
    const base = withState(createRound(plainSeller), { mood: 60, currentAsk: 280_000 });
    const floor = computeDynamicFloor(base, plainSeller);
    const s = withState(base, { lastPlayerOffer: floor - 5_000, playerOffers: [floor - 5_000] });
    const { state, plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    expect(plan.decision.kind).toBe("callback");
    if (plan.decision.kind !== "callback") return;
    expect(plan.decision.price).toBeLessThan(280_000);
    expect(plan.decision.price).toBeGreaterThanOrEqual(plan.dynamicFloor);

    const out = resolveTurn(state, plainSeller, plan, llm({ counter_offer: 1 }), "Mas");
    expect(out.state.status).toBe("active");
    expect(out.state.currentAsk).toBe(plan.decision.price); // LLM can't override the callback price
  });

  it("lets the player go when the last offer is too far below the floor", () => {
    const s = withState(createRound(plainSeller), { mood: 80, lastPlayerOffer: 100_000, playerOffers: [100_000] });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    expect(plan.decision.kind).toBe("let_go");
  });

  it("lets the player go when mood is below the threshold", () => {
    const base = withState(createRound(plainSeller), { mood: plainSeller.walkAwayMoodThreshold - 1 });
    const floor = computeDynamicFloor(base, plainSeller);
    const s = withState(base, { lastPlayerOffer: floor, playerOffers: [floor] });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    expect(plan.decision.kind).toBe("let_go");
  });

  it("lets the player go when they never made an offer", () => {
    const s = withState(createRound(plainSeller), { mood: 90 });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    expect(plan.decision.kind).toBe("let_go");
  });

  it("a no-callback walk-away ends the round as no_deal", () => {
    const s = createRound(plainSeller);
    const { state, plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    const out = resolveTurn(state, plainSeller, plan, llm(), "Mas");
    expect(out.state.status).toBe("no_deal");
    expect(out.state.endReason).toBe("walked_away");
  });

  it("only one walk-away counts: the second one ends it", () => {
    const s = withState(createRound(plainSeller), { mood: 90, flags: { walkedAway: true }, lastPlayerOffer: 300_000 });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "walk_away" });
    expect(plan.decision.kind).toBe("let_go");
  });

  it("a deal after a callback marks the callback as successful", () => {
    const s = withState(createRound(plainSeller), { flags: { walkedAway: true, callbackOffered: true }, currentAsk: 240_000 });
    const { state, plan } = planTurn(s, plainSeller, { message: "", action: "accept" });
    const out = resolveTurn(state, plainSeller, plan, llm(), "Mas");
    expect(out.state.flags.callbackSucceeded).toBe(true);
  });
});
