import type { LlmSellerOutput, RoundState, SellerConfig } from "@/lib/engine/types";
import { buSiti } from "@/lib/sellers/bu-siti";

/** A plain test seller with no traits, so the base engine can be tested in isolation. */
export const plainSeller: SellerConfig = {
  ...buSiti,
  id: "test-seller",
  traits: [],
  startClockMinutes: undefined,
};

export function llm(partial: Partial<LlmSellerOutput> = {}): LlmSellerOutput {
  return {
    reply: "Hmm, gimana ya.",
    counter_offer: 300_000,
    mood_delta: 0,
    tactics_detected: ["none"],
    player_language: "id",
    ...partial,
  };
}

export function withState(state: RoundState, patch: Partial<RoundState>): RoundState {
  return { ...structuredClone(state), ...patch };
}
