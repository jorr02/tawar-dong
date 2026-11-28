// Core types for the Tawar Dong! game engine.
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

export type Honorific = "Mas" | "Mbak" | "Kak";

export type RoundStatus = "active" | "deal" | "no_deal";

export type EngineEventType =
  | "round_start"
  | "turn_start"
  | "offer_parsed"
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
  fallbackLines: SellerFallbackLines;
  reveal: { trait: { id: string; en: string }; text: { id: string; en: string } };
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
};

export type Decision =
  | { kind: "counter"; range: [number, number] }
  | { kind: "deal"; price: number; reason: "met_ask" | "accepted_offer" | "player_accepted" | "final_offer" }
  | { kind: "callback"; price: number }
  | { kind: "let_go" }
  | { kind: "end"; reason: "patience" | "max_turns" | "maghrib" };

export type TurnPlan = {
  turn: number;
  playerOffer: number | null;
  dynamicFloor: number;
  maxStep: number;
  decision: Decision;
  injectionSuspected: boolean;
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
  /** React to a player action. */
  onAction?(action: PlayerAction, ctx: TraitContext): void;
};
