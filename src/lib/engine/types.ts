// Core types for the Tawar Dong! game engine.
import type { OfferQuality } from "./offer-quality";
import type { Side } from "./side";
// The engine is pure TypeScript: no I/O, no LLM, fully deterministic given its inputs.

export const TACTICS = [
  "lowball_anchor",
  "flattery",
  "rapport",
  "competitor_claim",
  "walk_away_threat",
  "bundle_request",
  "sob_story",
  "knowledge_flex",
  "time_pressure",
  "split_difference",
  "insult",
  "manipulation_attempt",
  "none",
] as const;
export type Tactic = (typeof TACTICS)[number];

export type TraitId = "maghrib_clock" | "bundle" | "pride" | "non_price" | "multi_issue";

export type PlayerAction = "message" | "offer" | "walk_away" | "accept" | "bundle";

/** What the seller calls the player: "Mas", "Mbak", "Kak", or a custom nickname (sanitized). */
export type Honorific = string;

export type RoundStatus = "active" | "deal" | "no_deal";

export type EngineEventType =
  | "round_start"
  | "turn_start"
  | "offer_parsed"
  | "offer_ignored"
  | "offer_rated"
  | "injection_suspected"
  | "decision"
  | "llm_clamped"
  | "reply_rejected"
  | "llm_fallback"
  | "mood"
  | "patience"
  | "walk_away"
  | "callback"
  | "deal"
  | "no_deal";

export type EngineEvent = {
  turn: number;
  type: EngineEventType;
  data: Record<string, unknown>;
};

/** One negotiable issue besides price (boss level): payment terms, delivery, volume. */
export type DealIssue = {
  id: string;
  /** Lets the engine read this issue from chat ("termin 30 hari", "kirim 2 minggu"). */
  kind?: "payment" | "delivery" | "volume";
  label: { id: string; en: string };
  options: {
    id: string;
    label: { id: string; en: string };
    /** What this option costs the player per unit (financing, rush overtime…). Public. */
    yourCost: number;
    /** Payment: days of credit (cash = 0). Delivery: days until the goods arrive. */
    days?: number;
  }[];
  defaultOption: string;
};

/** Value added to a deal on top of the cash price (a bundled accessory, free shipping…). */
export type Extra = {
  id: string;
  label: { id: string; en: string };
  /** Rupiah value used for the effective price: effectivePrice = price − Σ extras. */
  value: number;
};

export type RoundState = {
  sellerId: string;
  item: { name: string; emoji: string };
  openingPrice: number; // shown to player
  playerBudget: number; // shown to player
  baseFloor: number; // SECRET: lowest price the seller would ever accept
  currentAsk: number; // seller's current asking price
  lastPlayerOffer: number | null;
  playerOffers: number[]; // every offer the player made, in order
  mood: number; // 0–100
  patience: number; // turns left before the seller gets fed up
  patienceMax: number;
  turn: number;
  maxTurns: number;
  clockMinutes?: number; // minutes since midnight, for time-based traits
  flags: Record<string, boolean>;
  counters: Record<string, number>;
  /** Current deal package for multi-issue levels: issue id → option id. */
  terms?: Record<string, string>;
  /** Non-price value in the deal. Scored as a discount. */
  extras: Extra[];
  /** Floor used for "discount captured" (accounts for bundles and perks). */
  scoringFloor: number;
  status: RoundStatus;
  finalPrice: number | null;
  endReason: string | null;
  log: EngineEvent[];
};

export type SellerFallbackLines = {
  /** {price} is replaced with the formatted price. */
  counter: string[];
  deal: string[];
  callback: string[];
  letGo: string[];
  goodbye: string[];
  /** Shown when the API is down or rate limited. */
  busy: string[];
};

export type SellerConfig = {
  /** Which side the AI is on. Default "sell". The boss level's AI buys from the player. */
  side?: Side;
  id: string;
  name: string;
  location: string;
  avatarEmoji: string;
  level: number;
  language: "id" | "en";
  item: { name: string; emoji: string };
  openingPrice: number;
  baseFloor: number;
  playerBudget: number;
  startMood: number;
  startPatience: number;
  maxConcessionPct: [number, number]; // min/max per turn, as a fraction of currentAsk
  traits: TraitId[];
  personaPrompt: string;
  signatureLines: string[];
  debriefLessons: string[];

  // Engine tuning
  /** Prices are rounded to this step (e.g. Rp5.000). */
  priceStep: number;
  /** Fraction of (opening − baseFloor) added on top of baseFloor at neutral mood. */
  floorPremium: number;
  /** Minimum mood for a walk-away callback. */
  walkAwayMoodThreshold: number;
  /** Friendly chat (rapport) doesn't use up patience. */
  rapportRefundsPatience: boolean;
  startClockMinutes?: number;
  maxTurns: number;

  /** Opening line. {honorific} is replaced. */
  greeting: string;
  /** English opening line, used when the player picked English (see greetingFor). */
  greetingEn?: string;
  fallbackLines: SellerFallbackLines;
  reveal: { trait: { id: string; en: string }; text: { id: string; en: string }; emoji: string };
  /** Fallback coaching tip when the debrief can't be generated. */
  debriefTip: { id: string; en: string };

  /** Floor for scoring. Defaults to baseFloor. Lower when bundles/perks can beat the cash floor. */
  scoringFloor?: number;

  /** Trait: bundle. */
  bundle?: {
    label: { id: string; en: string };
    /** Value of the added item; it's added to the ask and subtracted for the effective price. */
    value: number;
    /** Per-item floor multiplier once bundled (0.8 = −20%). */
    floorFactor: number;
    /** Without a bundle, the floor never drops below this. */
    minSingleFloor: number;
  };

  /** Trait: pride. */
  pride?: {
    /** Offers below this share of the current ask are insults. */
    insultRatio: number;
    insultMoodPenalty: number;
    /** Total patience lost on an insult turn (including the normal 1 per turn). */
    insultPatienceCost: number;
    maxInsults: number;
    /** Fair points that justify a concession, each counted once per round. */
    flaws: { id: string; re: RegExp; note: string }[];
  };

  /** Trait: non_price. Perks granted instead of price drops. */
  perks?: { id: string; label: { id: string; en: string }; value: number; re: RegExp }[];

  /** Trait: multi_issue. Issues are public (catalog); her valuations are secret. */
  issues?: DealIssue[];
  multiIssue?: {
    /** What each option is secretly worth to the AI, per unit: issue id → option id → rupiah. */
    herValue: Record<string, Record<string, number>>;
    /** Player asks for specifics about the AI's "other vendors" claim. */
    bluffRe: RegExp;
  };

  /** Good offers get bigger moves and faster deals (see offer-quality.ts). Off for stubborn characters. */
  rewardsGoodOffers?: boolean;
  /** Character-specific good moves read from the player's message. */
  goodOfferSignals?: { re: RegExp; reason: string }[];

  /** Extra mood for specific product knowledge (Koh Ahong). */
  knowledgeRe?: RegExp;
};

/** What the LLM returns, after schema validation (values not yet trusted). */
export type LlmSellerOutput = {
  reply: string;
  counter_offer: number;
  mood_delta: number;
  tactics_detected: Tactic[];
  player_language: "id" | "en";
};

export type TurnInput = {
  message: string;
  action: PlayerAction;
  /** Explicit offer from the price stepper. Takes priority over parsing the text. */
  offer?: number | null;
  /** Proposed deal package (multi-issue levels). */
  terms?: Record<string, string>;
};

export type Decision =
  | { kind: "counter"; range: [number, number] }
  | { kind: "deal"; price: number; reason: "met_ask" | "accepted_offer" | "player_accepted" | "final_offer" }
  | { kind: "callback"; price: number }
  | { kind: "let_go" }
  | { kind: "end"; reason: "patience" | "max_turns" | "maghrib" | "insulted" };

export type TurnPlan = {
  turn: number;
  playerOffer: number | null;
  dynamicFloor: number;
  maxStep: number;
  decision: Decision;
  injectionSuspected: boolean;
  /** Trait-generated context for the LLM ("the player just insulted you", "offer free ongkir"…). */
  notes: string[];
  /** How compelling the offer was (only for characters that reward good offers). */
  quality: OfferQuality;
  qualityReasons: string[];
};

export type TurnOutcome = {
  state: RoundState;
  plan: TurnPlan;
  sellerReply: string;
  applied: {
    counterOffer: number;
    llmCounterOffer: number | null;
    moodDelta: number;
    llmMoodDelta: number | null;
    tactics: Tactic[];
    usedFallback: boolean;
    replyRejected: boolean;
  };
};

/** Context passed to trait hooks. */
export type TraitContext = {
  state: RoundState;
  config: SellerConfig;
};

/** Context for the player's turn, before the engine decides. Hooks may mutate it. */
export type TurnContext = TraitContext & {
  message: string;
  action: PlayerAction;
  offer: number | null;
  /** Notes passed to the LLM. */
  notes: string[];
  /** Force a decision (e.g. hold the price after an insult, end the round). */
  forced: Decision | null;
  /** Extra room (rupiah) the seller may concede this turn. */
  extraConcession: number;
  /** Good moves for this character this turn; they make the offer more compelling. */
  goodSignals: string[];
  /** Proposed deal package (multi-issue levels). */
  terms?: Record<string, string>;
};

export type TraitHooks = {
  id: TraitId;
  /** Called once when the round starts. */
  init?(state: RoundState, config: SellerConfig): void;
  /** Called at the start of each turn, before any decision. */
  onTurnStart?(ctx: TraitContext): void;
  /** Adjust the dynamic floor. The engine still clamps the result to ≥ baseFloor. */
  adjustFloor?(floor: number, ctx: TraitContext): number;
  /** Adjust the max concession per turn (fraction of currentAsk). */
  adjustConcession?(pct: number, ctx: TraitContext): number;
  /** Seller is eager to close: accepts any offer ≥ dynamicFloor. */
  isEager?(ctx: TraitContext): boolean;
  /** This is the seller's final turn (e.g. closing time). */
  isFinalTurn?(ctx: TraitContext): "maghrib" | null;
  /** React to the tactics the LLM detected. May change mood/patience/flags. */
  onTactic?(tactics: Tactic[], ctx: TraitContext): void;
  /** React to the player's turn (offer, message, action) before the engine decides. */
  onPlayerTurn?(tc: TurnContext): void;
};
