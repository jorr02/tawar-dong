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
    unranked,
  };
}

/** Only sent once the round is over. */
export function buildReveal(state: RoundState, config: SellerConfig, lang: "id" | "en"): Reveal {
  return { baseFloor: state.baseFloor, traitName: config.reveal.trait[lang], text: config.reveal.text[lang] };
}
