import { formatRupiah } from "../price-parse";
import type { TraitHooks } from "../types";

// Koh Ahong's hidden trait: "Bundle Brain".
// A single item barely moves below ~Rp600k. Add the accessory (📦 Bundle) and his
// per-item floor drops ~20%: the ask now covers both items, and the accessory's
// value is subtracted for the effective price. He also respects real product knowledge
// and gets prickly about obviously fake competitor prices.

export const bundleTrait: TraitHooks = {
  id: "bundle",

  onPlayerTurn(tc) {
    const b = tc.config.bundle;
    if (!b) return;
    if (tc.config.knowledgeRe?.test(tc.message)) tc.state.mood = Math.min(100, tc.state.mood + 3);
    if (tc.state.flags.bundled) tc.goodSignals.push("took the bundle deal");
    if (tc.action !== "bundle") return;
    if (tc.state.flags.bundled) {
      tc.notes.push(`The player asked about the bundle again, but the ${b.label.en} is already in the deal.`);
      return;
    }
    tc.state.flags.bundled = true;
    tc.state.currentAsk += b.value;
    tc.state.baseFloor = Math.round(tc.config.baseFloor * b.floorFactor) + b.value;
    tc.state.extras.push({ id: "bundle", label: b.label, value: b.value });
    tc.notes.push(
      `The player agreed to take the ${b.label.en} too. You're delighted: this is the deal you were hinting at. ` +
        `From now on every price is for the bundle (${tc.state.item.name} + ${b.label.en}); your ask for both is now ${formatRupiah(tc.state.currentAsk)}. ` +
        `Be noticeably more flexible from here.`,
    );
  },

  adjustFloor(floor, ctx) {
    const b = ctx.config.bundle;
    if (!b || ctx.state.flags.bundled) return floor;
    return Math.max(floor, b.minSingleFloor);
  },

  adjustConcession(pct, ctx) {
    return ctx.state.flags.bundled ? pct * 1.4 : pct;
  },

  onTactic(tactics, ctx) {
    if (tactics.includes("knowledge_flex")) ctx.state.mood += 2;
    if (tactics.includes("competitor_claim")) ctx.state.mood -= 4;
  },
};
