import type { TraitHooks } from "../types";

// Kak Rara's hidden trait: "No Nego (Katanya)".
// Her bio says HARGA PAS, but when the player pushes she gives perks instead of
// discounts: free ongkir, a free scrunchie, priority shipping, a member voucher.
// The engine converts each to rupiah for the effective price.

export const MIN_MOOD_FOR_PERKS = 40;

export const nonPriceTrait: TraitHooks = {
  id: "non_price",

  onPlayerTurn(tc) {
    const perks = tc.config.perks;
    if (!perks) return;
    if (tc.action === "walk_away" || tc.action === "accept") return;

    const granted = new Set(tc.state.extras.map((e) => e.id));
    const available = perks.filter((p) => !granted.has(p.id));
    if (available.length === 0) return;

    const asked = available.find((p) => p.re.test(tc.message));
    const pushing = tc.offer !== null && tc.offer < tc.state.currentAsk;
    if (!asked && !pushing) return;

    if (tc.state.mood < MIN_MOOD_FOR_PERKS) {
      tc.notes.push("You're a bit annoyed, so no extra perks right now.");
      return;
    }

    const perk = asked ?? available[0];
    tc.state.extras.push({ id: perk.id, label: perk.label, value: perk.value });
    tc.notes.push(
      `Your price is "pas" (fixed), so instead of a real discount, offer this perk now as a special favour: ${perk.label.id} (${perk.label.en}). ` +
        `Mention it clearly in your reply.`,
    );
  },
};
