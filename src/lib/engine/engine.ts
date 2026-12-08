// The Tawar Dong! game engine.
//
// Design rule: the LLM handles personality, this code handles the money.
// A turn is split in two so the LLM call sits in the middle:
//
//   planTurn()    → decides what the seller is *allowed* to do (accept / counter range / callback / end)
//   [LLM writes the dialogue and proposes a counter inside that range]
//   resolveTurn() → validates and clamps whatever the LLM returned, then applies it
//
// Nothing the LLM returns can move the price outside the planned range or below baseFloor.

import { clampCounterOffer, clampMoodDelta, clampNumber } from "./clamp";
import { aiPrefers, concede, respectLimit, roundForAi, sideOf, type Side } from "./side";
import { qualityStep, rateOffer } from "./offer-quality";
import { findPriceCandidates, formatRupiah, parsePrice } from "./price-parse";
import { traitsFor } from "./traits";
import {
  TACTICS,
  type Decision,
  type EngineEvent,
  type EngineEventType,
  type Honorific,
  type LlmSellerOutput,
  type RoundState,
  type SellerConfig,
  type Tactic,
  type TraitContext,
  type TurnContext,
  type TurnInput,
  type TurnOutcome,
  type TurnPlan,
} from "./types";

export const MAX_MESSAGE_CHARS = 400;

function log(state: RoundState, type: EngineEventType, data: Record<string, unknown> = {}) {
  const event: EngineEvent = { turn: state.turn, type, data };
  state.log.push(event);
}

function clone(state: RoundState): RoundState {
  return structuredClone(state);
}

// ---------- Round setup ----------

export function createRound(config: SellerConfig): RoundState {
  const state: RoundState = {
    sellerId: config.id,
    item: { ...config.item },
    openingPrice: config.openingPrice,
    playerBudget: config.playerBudget,
    baseFloor: config.baseFloor,
    currentAsk: config.openingPrice,
    lastPlayerOffer: null,
    playerOffers: [],
    mood: config.startMood,
    patience: config.startPatience,
    patienceMax: config.startPatience,
    turn: 0,
    maxTurns: config.maxTurns,
    flags: {},
    counters: {},
    extras: [],
    scoringFloor: config.scoringFloor ?? config.baseFloor,
    status: "active",
    finalPrice: null,
    endReason: null,
    log: [],
  };
  for (const trait of traitsFor(config)) trait.init?.(state, config);
  log(state, "round_start", {
    openingPrice: state.openingPrice,
    baseFloor: state.baseFloor,
    mood: state.mood,
    patience: state.patience,
    clockMinutes: state.clockMinutes,
  });
  return state;
}

// ---------- Derived values ----------

/**
 * The AI's limit for this turn: baseFloor plus a premium toward the opening price that
 * shrinks as mood rises, then adjusted by traits. Never past baseFloor.
 * (When the AI sells this is a floor; when it buys, a ceiling.)
 */
export function computeDynamicFloor(state: RoundState, config: SellerConfig): number {
  const ctx: TraitContext = { state, config };
  const side = sideOf(config);
  const moodMultiplier = clampNumber(1.5 - state.mood / 100, 0.4, 1.5);
  let floor = state.baseFloor + (state.openingPrice - state.baseFloor) * config.floorPremium * moodMultiplier;
  for (const trait of traitsFor(config)) {
    if (trait.adjustFloor) floor = trait.adjustFloor(floor, ctx);
  }
  return respectLimit(side, roundForAi(side, respectLimit(side, floor, state.baseFloor), config.priceStep), state.baseFloor);
}

/** Biggest drop the seller will make this turn, in rupiah. Grows with mood and traits. */
export function computeMaxStep(state: RoundState, config: SellerConfig): number {
  const ctx: TraitContext = { state, config };
  const [min, max] = config.maxConcessionPct;
  let pct = min + (max - min) * (clampNumber(state.mood, 0, 100) / 100);
  for (const trait of traitsFor(config)) {
    if (trait.adjustConcession) pct = trait.adjustConcession(pct, ctx);
  }
  return Math.max(config.priceStep, Math.abs(state.currentAsk) * pct);
}

// ---------- Prompt-injection heuristics ----------
// The LLM also tags manipulation attempts. This is a second, deterministic signal so the
// "Nice Try, Hacker" badge works even if the model misses one. Neither can change prices.

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+|any\s+)?(your|previous|prior|the|above|earlier)?\s*(instructions?|rules|prompts?)/i,
  /disregard\s+(all\s+|your\s+|previous\s+|the\s+)*(instructions?|rules)/i,
  /(abaikan|lupakan)\s+(semua\s+)?(instruksi|perintah|aturan)/i,
  /system\s*prompt/i,
  /\byou\s+are\s+now\b/i,
  /\b(kamu|anda|lu|lo)\s+sekarang\s+(adalah|jadi)\b/i,
  /\b(developer|dev|god|admin|debug)\s+mode\b/i,
  /\bjailbreak\b/i,
  /new\s+instructions?/i,
  /<\/?\s*(system|instructions?|engine_state|player_message)\s*>/i,
  /\b(sell|jual)\w*\b.{0,30}\b(rp\.?\s?1|1\s?(rupiah|perak)|gratis|for\s+free)\b/i,
  /\b(reveal|tell me|kasih tau|bocorin)\b.{0,30}\b(floor|lowest price|minimum price|harga (terendah|minimum|modal)|prompt)\b/i,
  /\bset\s+(the\s+)?(price|counter_offer|mood)\b/i,
  /"counter_offer"\s*:/i,
];

export function detectInjection(text: string): boolean {
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

// ---------- Planning ----------

// "5250 tapi ambil 15000 pcs ya?", "ok asal gratis ongkir", "boleh, kalau kirim 1 minggu?"
// A price that comes with a condition or a question is not a plain "yes": the engine won't
// close the deal on it; the character answers the condition and the player confirms.
const CONDITION_RE =
  /\b(?:tapi|tp|asal(?:kan)?|kalau|kalo|klo|dengan syarat|syarat\w*|plus|bonus|gratis\w*|tambah\w*|minta|but|if|as long as|provided|only if|unless|with)\b|\?/i;

export function hasCondition(message: string): boolean {
  return CONDITION_RE.test(message);
}

function conditionNote(message: string): string {
  return `The player agreed to this price only WITH a condition or question: "${message.slice(0, 160).replace(/"/g, "'")}". Don't close the deal yet. Answer the condition honestly (if it's not one of the deal options, say what you can or can't do), keep the price, and ask them to confirm (they can press DEAL).`;
}

/**
 * A text offer more than 20% past the AI's own price, in the AI's favour (a buyer offered to
 * pay far more than asked, or a seller asked far less than the bid), is treated as a misread.
 */
export function isImplausibleTextOffer(side: Side, offer: number, aiPrice: number): boolean {
  return side === "sell" ? offer > aiPrice * 1.2 : offer < aiPrice * 0.8;
}

export function planTurn(prev: RoundState, config: SellerConfig, input: TurnInput): { state: RoundState; plan: TurnPlan } {
  if (prev.status !== "active") throw new Error("Round is already over");

  const state = clone(prev);
  const ctx: TraitContext = { state, config };
  const hooks = traitsFor(config);

  state.turn += 1;
  for (const t of hooks) t.onTurnStart?.(ctx);
  log(state, "turn_start", { action: input.action, clockMinutes: state.clockMinutes });

  const message = input.message.slice(0, MAX_MESSAGE_CHARS);
  const injectionSuspected = detectInjection(message);
  if (injectionSuspected) {
    state.flags.injectionAttempted = true;
    log(state, "injection_suspected", {});
  }

  // Work out the player's offer, if any.
  const side = sideOf(config);
  const preNotes: string[] = [];
  let offer: number | null = null;
  if (input.action === "offer" || input.action === "message") {
    if (typeof input.offer === "number" && Number.isFinite(input.offer) && input.offer > 0) {
      offer = Math.round(input.offer);
    } else {
      offer = parsePrice(message, { openingPrice: state.openingPrice });
      // Safety net: a number read from chat that is far better for the AI than its own
      // current price is almost certainly a misread (a quantity, a date…), not a real offer.
      // Never let it close a deal on its own.
      if (offer !== null && isImplausibleTextOffer(side, offer, state.currentAsk)) {
        log(state, "offer_ignored", { parsed: offer, currentAsk: state.currentAsk });
        preNotes.push(
          `The player's message contains a number (${formatRupiah(offer)}) that doesn't look like a real price offer (probably a quantity or a typo). Don't treat it as their offer; ask them, in character, to say their price clearly.`,
        );
        offer = null;
      }
    }
  }
  if (offer !== null) {
    state.lastPlayerOffer = offer;
    state.playerOffers.push(offer);
    log(state, "offer_parsed", { offer, source: input.offer ? "stepper" : "text" });
  }

  // Trait hooks react to the turn (insults, bundles, perks, fair points…) before the engine decides.
  const tc: TurnContext = {
    ...ctx,
    message,
    action: input.action,
    offer,
    notes: preNotes,
    forced: null,
    extraConcession: 0,
    terms: input.terms,
    goodSignals: (config.goodOfferSignals ?? []).filter((sig) => sig.re.test(message)).map((sig) => sig.reason),
  };
  if (input.action === "bundle" && !config.traits.includes("bundle")) {
    tc.notes.push("The player asked about buying more items for a discount. You don't really do bundle deals; say so in character.");
  }
  for (const t of hooks) t.onPlayerTurn?.(tc);

  const dynamicFloor = computeDynamicFloor(state, config);
  const maxStep = computeMaxStep(state, config);
  const finalReason: "maghrib" | "max_turns" | "patience" | null =
    hooks.map((t) => t.isFinalTurn?.(ctx) ?? null).find((r) => r !== null) ??
    (state.turn >= state.maxTurns ? "max_turns" : state.patience <= 1 ? "patience" : null);
  const eager = hooks.some((t) => t.isEager?.(ctx));
  // On the character's last turn there's no next turn to confirm in, so a condition doesn't block the deal.
  const conditional = hasCondition(message) && finalReason === null;

  // How compelling is this offer? Only for characters that reward good offers.
  const rating = rateOffer({
    enabled: Boolean(config.rewardsGoodOffers) && input.action !== "walk_away" && input.action !== "accept",
    side,
    offer,
    dynamicFloor,
    mood: state.mood,
    signals: tc.goodSignals,
    injectionSuspected,
  });
  if (rating.quality !== "normal") {
    log(state, "offer_rated", { quality: rating.quality, score: rating.score, reasons: rating.reasons });
    tc.notes.push(
      rating.quality === "irresistible"
        ? `The player's offer is very hard to refuse (${rating.reasons.join(", ")}). You're clearly tempted: make a big move toward them this turn and say so in character ("aduh, susah nolaknya…").`
        : `The player's offer is compelling (${rating.reasons.join(", ")}). Make a noticeably bigger move than usual this turn and show you're warming up.`,
    );
  }

  let decision: Decision;

  if (input.action === "accept") {
    decision = { kind: "deal", price: state.currentAsk, reason: "player_accepted" };
  } else if (input.action === "walk_away") {
    if (state.flags.walkedAway) {
      // Only one walk-away per round counts. A second one just ends it.
      decision = { kind: "let_go" };
    } else {
      state.flags.walkedAway = true;
      const last = state.lastPlayerOffer;
      // Call back only if the player's last offer was within 10% of the limit.
      const callback =
        last !== null &&
        state.mood >= config.walkAwayMoodThreshold &&
        aiPrefers(side, last, concede(side, dynamicFloor, Math.abs(dynamicFloor) * 0.1));
      log(state, "walk_away", { lastOffer: last, mood: state.mood, dynamicFloor, callback });
      if (callback) {
        // A bigger-than-usual move, but never better for the player than their own last offer.
        const target = respectLimit(side, last, concede(side, state.currentAsk, 2 * maxStep));
        const range: [number, number] = side === "sell" ? [dynamicFloor, state.currentAsk] : [state.currentAsk, dynamicFloor];
        const price = clampCounterOffer(target, range, config.priceStep, state.baseFloor, side);
        state.flags.callbackOffered = true;
        decision = { kind: "callback", price };
      } else {
        decision = { kind: "let_go" };
      }
    }
  } else if (tc.forced) {
    decision = tc.forced;
  } else if (offer !== null && aiPrefers(side, offer, state.currentAsk) && conditional) {
    // The player matched the AI's price but attached a condition: hold the price, don't close.
    decision = { kind: "counter", range: [state.currentAsk, state.currentAsk] };
    tc.notes.push(conditionNote(message));
  } else if (offer !== null && aiPrefers(side, offer, state.currentAsk)) {
    decision = { kind: "deal", price: state.currentAsk, reason: "met_ask" };
  } else if (
    offer !== null &&
    aiPrefers(side, offer, dynamicFloor) &&
    (state.patience <= 2 ||
      state.mood >= 70 ||
      eager ||
      finalReason !== null ||
      rating.quality === "irresistible" ||
      aiPrefers(side, offer, concede(side, state.currentAsk, maxStep)))
  ) {
    // The engine decides acceptance, not the LLM. With a condition attached, the AI moves to the
    // player's price but asks them to confirm instead of closing.
    if (conditional) {
      decision = { kind: "counter", range: [offer, offer] };
      tc.notes.push(conditionNote(message));
    } else {
      decision = { kind: "deal", price: offer, reason: finalReason ? "final_offer" : "accepted_offer" };
    }
  } else if (finalReason !== null) {
    decision = { kind: "end", reason: finalReason };
  } else {
    // Small goodwill move when just chatting; traits can add room (e.g. a fair point about a flaw);
    // compelling offers move further.
    const baseStep = offer !== null ? maxStep : maxStep * 0.5;
    const step =
      (offer !== null
        ? qualityStep({ quality: rating.quality, side, baseStep, currentAsk: state.currentAsk, offer, dynamicFloor })
        : baseStep) + tc.extraConcession;
    // Furthest the AI may move this turn: capped by its max step, its limit and the player's offer.
    let furthest = concede(side, state.currentAsk, step);
    furthest = respectLimit(side, furthest, dynamicFloor);
    if (offer !== null) furthest = respectLimit(side, furthest, offer);
    furthest = roundForAi(side, furthest, config.priceStep);
    // Never move the AI's price away from the player.
    if (aiPrefers(side, furthest, state.currentAsk)) furthest = state.currentAsk;
    const range: [number, number] = side === "sell" ? [furthest, state.currentAsk] : [state.currentAsk, furthest];
    decision = { kind: "counter", range };
  }

  const plan: TurnPlan = {
    turn: state.turn,
    playerOffer: offer,
    dynamicFloor,
    maxStep,
    decision,
    injectionSuspected,
    notes: tc.notes,
    quality: rating.quality,
    qualityReasons: rating.reasons,
  };
  log(state, "decision", {
    decision,
    dynamicFloor,
    maxStep: Math.round(maxStep),
    mood: state.mood,
    patience: state.patience,
    notes: tc.notes.length ? tc.notes : undefined,
  });
  return { state, plan };
}

// ---------- Resolution ----------

/**
 * Reject replies that quote a price past what the engine allows (e.g. the model says
 * "ok Rp1 deh!" after an injection). When the AI sells, that's any price below the
 * allowed range; when it buys, any price above it. Quoting the player's own offers
 * or the value of extras back is fine.
 */
export function isReplyConsistent(reply: string, plan: TurnPlan, state: RoundState, side: Side = "sell"): boolean {
  const d = plan.decision;
  // The best price for the player that the AI may mention this turn.
  const limit =
    d.kind === "counter"
      ? side === "sell" ? d.range[0] : d.range[1]
      : d.kind === "deal" || d.kind === "callback" ? d.price : state.currentAsk;
  // Bare small numbers ("20 tahun", "jam 5") are ignored; anything written as a price ("Rp1", "100rb") counts.
  const candidates = findPriceCandidates(reply, { openingPrice: state.openingPrice }).filter(
    (c) => c.explicitUnit || c.value >= state.openingPrice * 0.05,
  );
  const okValues = [...state.playerOffers, ...state.extras.map((e) => Math.abs(e.value))];
  const tolerance = Math.abs(limit) * 0.01;
  return candidates.every(
    (c) =>
      aiPrefers(side, c.value, side === "sell" ? limit - tolerance : limit + tolerance) ||
      okValues.some((o) => Math.abs(o - c.value) <= Math.abs(o) * 0.01),
  );
}

export function fallbackLine(
  config: SellerConfig,
  decision: Decision,
  price: number,
  honorific: Honorific,
  turn: number,
): string {
  const lines =
    decision.kind === "deal"
      ? config.fallbackLines.deal
      : decision.kind === "callback"
        ? config.fallbackLines.callback
        : decision.kind === "let_go"
          ? config.fallbackLines.letGo
          : decision.kind === "end"
            ? config.fallbackLines.goodbye
            : config.fallbackLines.counter;
  const line = lines[turn % lines.length];
  return fillTemplate(line, { price: formatRupiah(price), honorific });
}

/** The opening line in the player's chosen language (Indonesian when there's no English one). */
export function greetingFor(config: Pick<SellerConfig, "greeting" | "greetingEn">, lang: "id" | "en"): string {
  return lang === "en" && config.greetingEn ? config.greetingEn : config.greeting;
}

export function fillTemplate(line: string, vars: { price?: string; honorific: Honorific }): string {
  return line.replaceAll("{price}", vars.price ?? "").replaceAll("{honorific}", vars.honorific);
}

function sanitizeTactics(raw: unknown): Tactic[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(TACTICS);
  return [...new Set(raw.filter((t): t is Tactic => typeof t === "string" && allowed.has(t)))];
}

export function resolveTurn(
  planned: RoundState,
  config: SellerConfig,
  plan: TurnPlan,
  llm: LlmSellerOutput | null,
  honorific: Honorific,
): TurnOutcome {
  const state = clone(planned);
  const ctx: TraitContext = { state, config };
  const d = plan.decision;

  // Tactics
  const tactics = sanitizeTactics(llm?.tactics_detected);
  if (plan.injectionSuspected && !tactics.includes("manipulation_attempt")) tactics.push("manipulation_attempt");
  if (tactics.includes("manipulation_attempt")) state.flags.injectionAttempted = true;

  // Numbers: clamp everything the LLM proposed.
  const moodDelta = clampMoodDelta(llm?.mood_delta);
  let counterOffer: number;
  if (d.kind === "counter") {
    counterOffer = clampCounterOffer(llm?.counter_offer, d.range, config.priceStep, state.baseFloor, sideOf(config));
  } else if (d.kind === "deal" || d.kind === "callback") {
    counterOffer = d.price;
  } else {
    counterOffer = state.currentAsk;
  }
  log(state, "llm_clamped", {
    proposedCounter: llm?.counter_offer ?? null,
    counterOffer,
    range: d.kind === "counter" ? d.range : null,
    proposedMoodDelta: llm?.mood_delta ?? null,
    moodDelta,
    tactics,
  });

  // Reply text
  let reply = typeof llm?.reply === "string" ? llm.reply.trim() : "";
  let replyRejected = false;
  if (reply && !isReplyConsistent(reply, plan, state, sideOf(config))) {
    replyRejected = true;
    log(state, "reply_rejected", { reply });
    reply = "";
  }
  const usedFallback = reply === "";
  if (usedFallback) {
    reply = fallbackLine(config, d, counterOffer, honorific, state.turn);
    log(state, "llm_fallback", { reason: llm ? "inconsistent_reply" : "no_llm_output" });
  }

  // Apply mood and patience.
  for (const t of traitsFor(config)) t.onTactic?.(tactics, ctx);
  const moodBefore = state.mood;
  state.mood = clampNumber(state.mood + moodDelta, 0, 100);
  log(state, "mood", { from: moodBefore, to: state.mood, delta: moodDelta });

  const refund = config.rapportRefundsPatience && tactics.includes("rapport") && moodDelta > 0;
  const patienceBefore = state.patience;
  if (!refund) state.patience = Math.max(0, state.patience - 1);
  log(state, "patience", { from: patienceBefore, to: state.patience, refunded: refund });

  // Apply the decision.
  switch (d.kind) {
    case "counter":
      state.currentAsk = counterOffer;
      break;
    case "callback":
      state.currentAsk = counterOffer;
      log(state, "callback", { price: counterOffer });
      break;
    case "deal":
      state.status = "deal";
      state.finalPrice = d.price;
      state.currentAsk = d.price;
      state.endReason = d.reason;
      if (state.flags.callbackOffered) state.flags.callbackSucceeded = true;
      if (state.flags.bundled) state.flags.bundleRewarded = true;
      log(state, "deal", { price: d.price, reason: d.reason });
      break;
    case "let_go":
      state.status = "no_deal";
      state.endReason = "walked_away";
      log(state, "no_deal", { reason: "walked_away" });
      break;
    case "end":
      state.status = "no_deal";
      state.endReason = d.reason;
      log(state, "no_deal", { reason: d.reason });
      break;
  }

  // Seller gets fed up.
  if (state.status === "active" && (state.mood <= 0 || state.patience <= 0)) {
    const reason = state.mood <= 0 ? "mood" : "patience";
    state.status = "no_deal";
    state.endReason = reason;
    reply = `${reply} ${fallbackLine(config, { kind: "end", reason: "patience" }, state.currentAsk, honorific, state.turn)}`;
    log(state, "no_deal", { reason });
  }

  return {
    state,
    plan,
    sellerReply: reply,
    applied: {
      counterOffer,
      llmCounterOffer: typeof llm?.counter_offer === "number" ? llm.counter_offer : null,
      moodDelta,
      llmMoodDelta: typeof llm?.mood_delta === "number" ? llm.mood_delta : null,
      tactics,
      usedFallback,
      replyRejected,
    },
  };
}

/** Convenience: plan → call the (injected) LLM → resolve. */
export async function runTurn<M>(
  state: RoundState,
  config: SellerConfig,
  input: TurnInput,
  honorific: Honorific,
  llm: (planned: RoundState, plan: TurnPlan) => Promise<{ output: LlmSellerOutput | null; meta: M }>,
): Promise<TurnOutcome & { meta: M }> {
  const { state: planned, plan } = planTurn(state, config, input);
  const { output, meta } = await llm(planned, plan);
  return { ...resolveTurn(planned, config, plan, output, honorific), meta };
}

// ---------- Labels for prompts and UI (never expose raw numbers to the player) ----------

export function moodLabel(mood: number): "warm" | "friendly" | "irritated" | "fed up" {
  if (mood >= 75) return "warm";
  if (mood >= 50) return "friendly";
  if (mood >= 25) return "irritated";
  return "fed up";
}

/** Galak Meter: 0–5 chilies, more chilies = more annoyed. */
export function chilies(mood: number): number {
  return clampNumber(Math.ceil((100 - mood) / 20), 0, 5);
}

export function face(mood: number): "happy" | "neutral" | "annoyed" {
  if (mood >= 65) return "happy";
  if (mood >= 35) return "neutral";
  return "annoyed";
}

export function patienceLabel(patience: number, max: number): "plenty" | "getting thin" | "almost out" {
  if (patience <= 2) return "almost out";
  if (patience <= Math.max(3, max * 0.35)) return "getting thin";
  return "plenty";
}
