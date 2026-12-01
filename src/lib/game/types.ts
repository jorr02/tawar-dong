// Shapes shared by the route handlers and the browser.
import type { Grade, RoundResult } from "@/lib/engine/scoring";
import type { Decision, Honorific, PlayerAction, Tactic } from "@/lib/engine/types";
import type { JuraganState, TradeResult } from "@/lib/juragan/store";

export type { Grade, Honorific, PlayerAction, RoundResult, Tactic };

export type TranscriptEntry = {
  role: "seller" | "player";
  text: string;
  turn: number;
  action?: PlayerAction;
  offer?: number | null;
  tactics?: Tactic[];
  /** Seller line that came from a fallback rather than the LLM. */
  fallback?: boolean;
  callback?: boolean;
  /** The seller was won over by a compelling offer this turn (shown as a small tag). */
  interest?: "strong" | "irresistible";
};

/** What the browser is allowed to know about the round. No floor, no raw mood. */
export type PublicView = {
  sellerId: string;
  status: "active" | "deal" | "no_deal";
  turn: number;
  maxTurns: number;
  currentAsk: number;
  openingPrice: number;
  playerBudget: number;
  lastPlayerOffer: number | null;
  chilies: number; // 0–5 Galak Meter
  face: "happy" | "neutral" | "annoyed";
  patience: number;
  patienceMax: number;
  clockMinutes: number | null;
  walkedAway: boolean;
  bundled: boolean;
  /** Non-price value in the deal (bundled item, perks). */
  extras: { id: string; label: { id: string; en: string }; value: number }[];
  /** currentAsk minus the value of extras. */
  effectiveAsk: number;
  /** Deal package on multi-issue levels (issue id → option id). */
  terms: Record<string, string> | null;
  unranked: boolean;
};

export type DevTurnInfo = {
  turn: number;
  decision: Decision;
  dynamicFloor: number;
  maxStep: number;
  playerOffer: number | null;
  rawLlm: unknown;
  clamped: {
    counterOffer: number;
    llmCounterOffer: number | null;
    moodDelta: number;
    llmMoodDelta: number | null;
  };
  mood: number;
  patience: number;
  tactics: Tactic[];
  usedFallback: boolean;
  replyRejected: boolean;
  quality: "normal" | "strong" | "irresistible";
  qualityReasons: string[];
  usage: { input_tokens: number; output_tokens: number } | null;
  latencyMs: number;
  model: string;
  attempts: number;
  error: string | null;
};

export type Reveal = {
  baseFloor: number;
  /** Best effective price possible with bundles/perks, when different from the cash floor. */
  bestEffectivePrice: number | null;
  traitName: string;
  text: string;
  emoji: string;
};

export type StartResponse = {
  token: string;
  /** The nickname after server-side cleaning. */
  honorific: string;
  view: PublicView;
  transcript: TranscriptEntry[];
};

export type TurnResponse = {
  token: string;
  view: PublicView;
  player: TranscriptEntry;
  seller: TranscriptEntry;
  result: RoundResult | null;
  reveal: Reveal | null;
  /** Signed share-link token, once the round is over. */
  share: string | null;
  dev: DevTurnInfo | null;
  /** Mode Juragan haggle, once it's over: how the deal settled (null trade = no deal) and the new state. */
  juragan?: { trade: TradeResult | null; state: JuraganState | null };
};

export type Debrief = {
  headline: string;
  key_moments: { turn: number; tactic: string; comment: string }[];
  concepts: string[];
  tip: string;
};

export type DebriefResponse = {
  debrief: Debrief;
  generatedBy: "claude" | "fallback";
  dev: { usage: { input_tokens: number; output_tokens: number } | null; latencyMs: number; model: string } | null;
};

export type ApiError = { error: string; message: string };
