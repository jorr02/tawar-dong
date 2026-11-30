import { parseTermsFromText } from "../terms-parse";
import type { DealIssue, Extra, RoundState, SellerConfig, TraitHooks } from "../types";

// Ci Novi's hidden trait: "Multi-Issue Deal" (boss level, the AI buys from the player).
// She negotiates price, payment terms, delivery and volume. Each option is secretly
// worth something to her (raising her price ceiling) and costs the player something
// (lowering the player's deal value). She values long payment terms and fast
// delivery far more than they cost the player: trading terms for price (logrolling)
// is the way to an S grade. Her "two other vendors" line is partly a bluff.

/** Fill in defaults and drop anything that isn't a known issue/option. */
export function sanitizeTerms(issues: DealIssue[], terms: Record<string, string> | undefined, base?: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const wanted = terms?.[issue.id];
    const valid = issue.options.some((o) => o.id === wanted);
    out[issue.id] = valid ? wanted! : (base?.[issue.id] ?? issue.defaultOption);
  }
  return out;
}

/** Her secret valuation of a package, per unit. */
export function herValue(config: SellerConfig, terms: Record<string, string>): number {
  const values = config.multiIssue?.herValue ?? {};
  return Object.entries(terms).reduce((sum, [issue, option]) => sum + (values[issue]?.[option] ?? 0), 0);
}

/** The player's cost of a package, per unit, as extras (subtracted for the deal value). */
export function playerCosts(config: SellerConfig, terms: Record<string, string>): Extra[] {
  const extras: Extra[] = [];
  for (const issue of config.issues ?? []) {
    const option = issue.options.find((o) => o.id === terms[issue.id]);
    if (option && option.yourCost !== 0) {
      extras.push({
        id: `term_${issue.id}`,
        label: { id: `${issue.label.id}: ${option.label.id}`, en: `${issue.label.en}: ${option.label.en}` },
        value: option.yourCost,
      });
    }
  }
  return extras;
}

/** Best deal value the player can possibly reach: her ceiling minus their costs, for the best package. */
export function bestDealValue(config: SellerConfig): number {
  const issues = config.issues ?? [];
  let best = 0;
  for (const issue of issues) {
    best += Math.max(...issue.options.map((o) => (config.multiIssue?.herValue[issue.id]?.[o.id] ?? 0) - o.yourCost));
  }
  return config.baseFloor + best;
}

const KIND_HINT: Record<NonNullable<DealIssue["kind"]>, string> = {
  payment: "termin/tempo = when YOU pay after delivery",
  delivery: "pengiriman = when the buttons ARRIVE",
  volume: "jumlah = how many buttons",
};

export function describeTerms(config: SellerConfig, terms: Record<string, string>): string {
  return (config.issues ?? [])
    .map((issue) => {
      const option = issue.options.find((o) => o.id === terms[issue.id]);
      const hint = issue.kind ? ` (${KIND_HINT[issue.kind]})` : "";
      return `${issue.label.en}${hint}: ${option?.label.en ?? "?"}`;
    })
    .join(" | ");
}

/** The full menu of options, so the model doesn't invent terms that don't exist. */
export function describeTermOptions(config: SellerConfig): string {
  return (config.issues ?? []).map((issue) => `${issue.label.en}: ${issue.options.map((o) => o.label.en).join(" / ")}`).join("; ");
}

/** Apply a package: her ceiling moves with her valuation, the player's costs become extras. */
function applyPackage(state: RoundState, config: SellerConfig) {
  const terms = state.terms ?? {};
  state.baseFloor = config.baseFloor + herValue(config, terms);
  state.extras = playerCosts(config, terms);
  // Worse terms can pull her current bid down to her new ceiling.
  if (state.currentAsk > state.baseFloor) state.currentAsk = state.baseFloor;
}

export const multiIssueTrait: TraitHooks = {
  id: "multi_issue",

  init(state, config) {
    state.terms = sanitizeTerms(config.issues ?? [], undefined);
    applyPackage(state, config);
  },

  onPlayerTurn(tc) {
    const { state, config } = tc;
    const issues = config.issues ?? [];

    // Terms come from the dropdowns, and terms typed in chat override them for this turn
    // ("termin bayar 1 bulan", "kirim 2 minggu"). The UI then syncs the dropdowns.
    const typed = parseTermsFromText(tc.message, issues);
    if (tc.terms || typed.length) {
      const next = sanitizeTerms(issues, tc.terms, state.terms);
      for (const term of typed) {
        next[term.issueId] = term.optionId;
        const issue = issues.find((i) => i.id === term.issueId)!;
        const option = issue.options.find((o) => o.id === term.optionId)!;
        const exact = (option.days ?? -1) === term.days;
        tc.notes.push(
          `The player wrote "${term.phrase}" for ${issue.kind === "payment" ? "PAYMENT terms (termin = when you pay)" : "DELIVERY time (pengiriman = when the buttons arrive)"}. ` +
            (exact
              ? `That is the "${option.label.en}" option.`
              : `The deal only has fixed options, so the game counts it as "${option.label.en}". If that differs from what they said, explain it in your own words.`),
        );
      }
      const changed = issues.some((i) => next[i.id] !== state.terms?.[i.id]);
      if (changed) {
        const before = herValue(config, state.terms ?? {});
        state.terms = next;
        applyPackage(state, config);
        const after = herValue(config, next);
        let note = `The player now proposes these terms: ${describeTerms(config, next)}.`;
        if (after > before) {
          state.mood = Math.min(100, state.mood + 4);
          note += " Privately these terms are worth a lot to you (more than you'd ever admit): be warmer and noticeably more flexible on price, but play it cool.";
        } else if (after < before) {
          state.mood = Math.max(0, state.mood - 3);
          note += " These terms are worse for you: push back on price.";
        }
        tc.notes.push(note);
      }
    }

    // A package with terms she secretly values makes any price offer more compelling.
    if (herValue(config, state.terms ?? {}) >= 600) tc.goodSignals.push("a terms package she secretly values");

    const bluffRe = config.multiIssue?.bluffRe;
    if (bluffRe && !state.flags.bluffCalled && bluffRe.test(tc.message)) {
      state.flags.bluffCalled = true;
      tc.goodSignals.push("saw through her 'other vendors' bluff");
      tc.extraConcession += Math.abs(state.currentAsk) * 0.03;
      tc.notes.push(
        "The player called your bluff about the 'two other vendors' by asking for specifics. You can't really back it up (one quote was lower quality plating, the other can't deliver on time). Get a little vague, back off slightly, and move on price.",
      );
    }
  },

  adjustFloor(floor, ctx) {
    // Once the bluff is called, half of her bargaining premium disappears.
    if (!ctx.state.flags.bluffCalled) return floor;
    const base = ctx.state.baseFloor;
    return base + (floor - base) * 0.5;
  },
};
