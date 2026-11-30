// How compelling the player's offer is, decided by the engine before the LLM replies.
//
// Only characters with `rewardsGoodOffers` use it (Bu Siti, Koh Ahong, Ci Novi). Stubborn ones
// (Kak Rara, Bang Jago) keep their own rules. A strong offer doubles the usual move; an
// irresistible one moves most of the way, or is accepted if it's already within the limit.
// The rating only uses facts the game can check, so typing "this is irresistible!" does nothing.

import { aiPrefers, concede, type Side } from "./side";

export type OfferQuality = "normal" | "strong" | "irresistible";

export type OfferRating = { quality: OfferQuality; score: number; reasons: string[] };

export function rateOffer(args: {
  enabled: boolean;
  side: Side;
  offer: number | null;
  dynamicFloor: number;
  mood: number;
  /** Character-specific good moves this turn (polite, knows the specs, good terms package…). */
  signals: string[];
  injectionSuspected: boolean;
}): OfferRating {
  const { enabled, side, offer, dynamicFloor, mood, signals, injectionSuspected } = args;
  if (!enabled || offer === null || injectionSuspected) return { quality: "normal", score: 0, reasons: [] };

  let score = 0;
  const reasons: string[] = [];

  // A realistic offer: within the character's limit, or close to it.
  if (aiPrefers(side, offer, dynamicFloor)) {
    score += 2;
    reasons.push("a realistic price");
  } else if (aiPrefers(side, offer, concede(side, dynamicFloor, Math.abs(dynamicFloor) * 0.08))) {
    score += 1;
    reasons.push("a price close to realistic");
  }

  // The relationship built up over earlier turns.
  if (mood >= 85) {
    score += 2;
    reasons.push("a great relationship so far");
  } else if (mood >= 70) {
    score += 1;
    reasons.push("a good relationship so far");
  }

  // The right tactic for this character, this turn (max 2 points).
  const unique = [...new Set(signals)];
  score += Math.min(2, unique.length);
  reasons.push(...unique);

  const quality: OfferQuality = score >= 5 ? "irresistible" : score >= 3 ? "strong" : "normal";
  return { quality, score, reasons };
}

/** Extra room the character may move this turn, on top of the usual step. */
export function qualityStep(args: {
  quality: OfferQuality;
  side: Side;
  baseStep: number;
  currentAsk: number;
  offer: number;
  dynamicFloor: number;
}): number {
  const { quality, side, baseStep, currentAsk, offer, dynamicFloor } = args;
  if (quality === "strong") return baseStep * 2;
  if (quality === "irresistible") {
    // Move 75% of the way toward the player's offer (or the limit, whichever the AI prefers).
    const target = side === "sell" ? Math.max(offer, dynamicFloor) : Math.min(offer, dynamicFloor);
    return Math.max(baseStep * 2, Math.abs(currentAsk - target) * 0.75);
  }
  return baseStep;
}
