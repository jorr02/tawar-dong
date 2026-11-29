import type { TraitHooks } from "../types";

// Bang Jago's hidden trait: "Harga Diri" (pride meter).
// An offer below 60% of his current ask is an insult: mood −25 and patience −2.
// Two insults and he ends the deal. Fair points (worn tyres, papers, a test ride)
// justify real concessions, each counted once.

export const prideTrait: TraitHooks = {
  id: "pride",

  onPlayerTurn(tc) {
    const p = tc.config.pride;
    if (!p) return;
    const { state } = tc;

    const isOffer = tc.action === "offer" || tc.action === "message";
    if (isOffer && tc.offer !== null && tc.offer < p.insultRatio * state.currentAsk) {
      state.flags.insulted = true;
      state.counters.insults = (state.counters.insults ?? 0) + 1;
      state.mood = Math.max(0, state.mood - p.insultMoodPenalty);
      // The normal −1 per turn is applied when the turn resolves.
      state.patience = Math.max(1, state.patience - (p.insultPatienceCost - 1));
      if (state.counters.insults >= p.maxInsults) {
        tc.forced = { kind: "end", reason: "insulted" };
        tc.notes.push("The player lowballed you AGAIN, way below what the bike is worth. That's the second insult. You're done: end it coldly and proudly. No new offer.");
      } else {
        tc.forced = { kind: "counter", range: [state.currentAsk, state.currentAsk] };
        tc.notes.push("The player's offer is an insult (far below what the bike is worth). React with offended pride (\"Lu nawar apa ngehina?\"), hold your price, and warn them not to do it again.");
      }
      return;
    }

    // One fair point per turn, each kind once per round.
    for (const flaw of p.flaws) {
      const key = `flaw_${flaw.id}`;
      if (!state.flags[key] && flaw.re.test(tc.message)) {
        state.flags[key] = true;
        state.counters.justified = (state.counters.justified ?? 0) + 1;
        state.mood = Math.min(100, state.mood + 4);
        tc.extraConcession += state.currentAsk * 0.03;
        tc.notes.push(`The player made a fair point: ${flaw.note}. Acknowledge it like a proud but honest man and give a reasoned concession.`);
        break;
      }
    }
  },

  adjustFloor(floor, ctx) {
    // Each fair point melts a quarter of the premium above his base floor.
    const j = ctx.state.counters.justified ?? 0;
    const base = ctx.state.baseFloor;
    return base + (floor - base) * Math.max(0.1, 1 - 0.25 * j);
  },
};
