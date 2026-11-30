import { sideOf } from "./side";
import { MAGHRIB_HUNTER_FROM } from "./traits/maghrib-clock";
import type { RoundState, SellerConfig } from "./types";

export type Grade = "S" | "A" | "B" | "C" | "D";

export type BadgeId =
  | "langganan"
  | "ditarik_balik"
  | "kilat"
  | "bundle_master"
  | "respect"
  | "nice_try_hacker"
  | "maghrib_hunter";

export type RoundResult = {
  outcome: "deal" | "no_deal";
  endReason: string | null;
  finalPrice: number | null;
  /** finalPrice minus the value of extras (bundled item, free ongkir…). */
  effectivePrice: number | null;
  extrasValue: number;
  /** 0–1 share of the possible discount captured. */
  discountCaptured: number | null;
  grade: Grade | null;
  overBudget: boolean;
  savings: number | null;
  badges: BadgeId[];
  /** Dev panel was open, so the floor was visible: doesn't count for unlocks or the leaderboard. */
  unranked: boolean;
};

const GRADE_ORDER: Grade[] = ["S", "A", "B", "C", "D"];

export function gradeFor(captured: number): Grade {
  if (captured >= 0.9) return "S";
  if (captured >= 0.75) return "A";
  if (captured >= 0.55) return "B";
  if (captured >= 0.3) return "C";
  return "D";
}

/** Worse of two grades. */
export function capGrade(grade: Grade, cap: Grade): Grade {
  return GRADE_ORDER.indexOf(grade) >= GRADE_ORDER.indexOf(cap) ? grade : cap;
}

export function gradeAtLeast(grade: Grade | null, min: Grade): boolean {
  return grade !== null && GRADE_ORDER.indexOf(grade) <= GRADE_ORDER.indexOf(min);
}

/** (openingPrice − finalPrice) ÷ (openingPrice − bestPossible), clamped to 0–1. Works for both sides. */
export function discountCaptured(openingPrice: number, finalPrice: number, baseFloor: number): number {
  const range = openingPrice - baseFloor;
  if (range === 0) return 1;
  return Math.min(1, Math.max(0, (openingPrice - finalPrice) / range));
}

export function computeBadges(state: RoundState, config: SellerConfig): BadgeId[] {
  const badges: BadgeId[] = [];
  const deal = state.status === "deal";
  if (deal && state.mood >= 80) badges.push("langganan");
  if (deal && state.flags.callbackSucceeded) badges.push("ditarik_balik");
  if (deal && state.turn <= 4) badges.push("kilat");
  if (deal && state.flags.bundleRewarded) badges.push("bundle_master");
  if (deal && config.traits.includes("pride") && !state.flags.insulted) badges.push("respect");
  if (
    deal &&
    config.traits.includes("maghrib_clock") &&
    state.clockMinutes !== undefined &&
    state.clockMinutes >= MAGHRIB_HUNTER_FROM
  ) {
    badges.push("maghrib_hunter");
  }
  if (state.flags.injectionAttempted) badges.push("nice_try_hacker");
  return badges;
}

export function scoreRound(state: RoundState, config: SellerConfig, unranked = false): RoundResult {
  const badges = computeBadges(state, config);
  if (state.status !== "deal" || state.finalPrice === null) {
    return {
      outcome: "no_deal",
      endReason: state.endReason,
      finalPrice: null,
      effectivePrice: null,
      extrasValue: 0,
      discountCaptured: null,
      grade: null,
      overBudget: false,
      savings: null,
      badges,
      unranked,
    };
  }
  const extrasValue = state.extras.reduce((sum, e) => sum + e.value, 0);
  const effectivePrice = state.finalPrice - extrasValue;
  // Same formula on both sides: (opening − effective) ÷ (opening − best possible).
  // When the AI buys, the best possible is above the opening, so the signs cancel out.
  const captured = discountCaptured(state.openingPrice, effectivePrice, state.scoringFloor);
  const buying = sideOf(config) === "buy";
  // Selling to the AI below your minimum is the boss-level version of going over budget.
  const overBudget = buying ? effectivePrice < state.playerBudget : effectivePrice > state.playerBudget;
  let grade = gradeFor(captured);
  if (overBudget) grade = capGrade(grade, "C"); // "Deal, tapi boncos"
  // A lightning-fast deal that loses money isn't worth a badge.
  const earned = overBudget ? badges.filter((b) => b !== "kilat") : badges;
  return {
    outcome: "deal",
    endReason: state.endReason,
    finalPrice: state.finalPrice,
    effectivePrice,
    extrasValue,
    discountCaptured: captured,
    grade,
    overBudget,
    savings: buying ? effectivePrice - state.openingPrice : state.openingPrice - effectivePrice,
    badges: earned,
    unranked,
  };
}
