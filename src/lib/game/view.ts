import { chilies, face } from "@/lib/engine/engine";
import type { RoundState, SellerConfig } from "@/lib/engine/types";
import type { PublicView, Reveal } from "./types";

/** Strip the secret parts of the state before it goes to the browser. */
export function publicView(state: RoundState, unranked: boolean): PublicView {
  return {
    sellerId: state.sellerId,
    status: state.status,
    turn: state.turn,
    maxTurns: state.maxTurns,
    currentAsk: state.currentAsk,
    openingPrice: state.openingPrice,
    playerBudget: state.playerBudget,
    lastPlayerOffer: state.lastPlayerOffer,
    chilies: chilies(state.mood),
    face: face(state.mood),
    patience: state.patience,
    patienceMax: state.patienceMax,
    clockMinutes: state.clockMinutes ?? null,
    walkedAway: Boolean(state.flags.walkedAway),
    bundled: Boolean(state.flags.bundled),
    extras: state.extras.map((e) => ({ id: e.id, label: e.label, value: e.value })),
    effectiveAsk: state.currentAsk - state.extras.reduce((s, e) => s + e.value, 0),
    terms: state.terms ?? null,
    unranked,
  };
}

/** Only sent once the round is over. */
export function buildReveal(state: RoundState, config: SellerConfig, lang: "id" | "en"): Reveal {
  return {
    baseFloor: config.baseFloor,
    bestEffectivePrice: state.scoringFloor !== config.baseFloor ? state.scoringFloor : null,
    traitName: config.reveal.trait[lang],
    text: config.reveal.text[lang],
    emoji: config.reveal.emoji,
  };
}
