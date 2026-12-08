import "server-only";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { fillTemplate, isReplyConsistent } from "@/lib/engine/engine";
import { sideOf } from "@/lib/engine/side";
import { formatRupiah } from "@/lib/engine/price-parse";
import { TACTICS, type Honorific, type LlmSellerOutput, type RoundState, type SellerConfig, type TurnPlan } from "@/lib/engine/types";
import type { TranscriptEntry } from "@/lib/game/types";
import { describeError, getClient, isMockMode, MODEL, sellerThinkingConfig } from "./client";
import { buildSellerSystemPrompt, buildSellerUserPrompt } from "./prompts";

// The LLM response contract. The schema guarantees shape; the engine still clamps every value.
export const SellerReplySchema = z.object({
  reply: z.string(),
  counter_offer: z.number(),
  mood_delta: z.number(),
  tactics_detected: z.array(z.enum(TACTICS)),
  player_language: z.enum(["id", "en"]),
});

export type SellerTurnMeta = {
  raw: unknown;
  usage: { input_tokens: number; output_tokens: number } | null;
  latencyMs: number;
  model: string;
  attempts: number;
  error: string | null;
  /** In-character "busy" line to use when the API failed. */
  busyLine: string | null;
};

export async function generateSellerTurn(args: {
  config: SellerConfig;
  state: RoundState;
  plan: TurnPlan;
  transcript: TranscriptEntry[];
  playerMessage: string;
  actionNote?: string;
  honorific: Honorific;
  /** The language the player picked in the game's settings. */
  lang?: "id" | "en";
}): Promise<{ output: LlmSellerOutput | null; meta: SellerTurnMeta }> {
  const started = Date.now();

  if (isMockMode()) {
    const output = mockSellerTurn(args.config, args.plan, args.state, args.honorific, args.playerMessage, args.lang);
    return {
      output,
      meta: { raw: { mock: true, ...output }, usage: null, latencyMs: Date.now() - started, model: "mock", attempts: 0, error: null, busyLine: null },
    };
  }

  const system = buildSellerSystemPrompt(args.config, args.honorific);
  const user = buildSellerUserPrompt(args);
  const client = getClient();
  let retryNote = "";
  let attempts = 0;
  let lastRaw: unknown = null;
  let error: string | null = null;
  let usage: SellerTurnMeta["usage"] = null;

  // Invalid JSON / refusal → retry once, then fall back.
  while (attempts < 2) {
    attempts++;
    try {
      const response = await client.messages.parse({
        model: MODEL,
        max_tokens: 400,
        system,
        messages: [{ role: "user", content: user + retryNote }],
        output_config: { effort: "low", format: zodOutputFormat(SellerReplySchema) },
        ...sellerThinkingConfig(),
      });
      const prev = usage as SellerTurnMeta["usage"];
      usage = {
        input_tokens: (prev?.input_tokens ?? 0) + response.usage.input_tokens,
        output_tokens: (prev?.output_tokens ?? 0) + response.usage.output_tokens,
      };
      lastRaw = response.content.find((b) => b.type === "text") ?? response.content;
      if (response.stop_reason === "refusal") {
        error = "refusal";
        continue;
      }
      if (response.parsed_output) {
        // The reply quotes a price below what the engine allows (often the model joking
        // about the player's "Rp1"). The engine would swap it for a stock line, so give
        // the model one chance to react without repeating the number.
        if (attempts < 2 && !isReplyConsistent(response.parsed_output.reply, args.plan, args.state, sideOf(args.config))) {
          error = "reply_quoted_low_price";
          lastRaw = response.parsed_output;
          retryNote =
            "\n\n(Your previous reply repeated a price outside ALLOWED_COUNTER. Write it again: react to the player in character, but don't repeat that number or any price outside ALLOWED_COUNTER. Say something like \"harga segitu\" instead.)";
          continue;
        }
        return {
          output: response.parsed_output,
          meta: { raw: response.parsed_output, usage, latencyMs: Date.now() - started, model: MODEL, attempts, error: null, busyLine: null },
        };
      }
      error = response.stop_reason === "max_tokens" ? "max_tokens" : "invalid_json";
    } catch (err) {
      error = describeError(err);
      // Retrying an auth error is pointless; rate limits were already retried by the SDK.
      if (error === "auth_error" || error === "rate_limited") break;
    }
  }

  const busy = args.config.fallbackLines.busy;
  const apiDown = error !== null && !["invalid_json", "refusal", "max_tokens", "reply_quoted_low_price"].includes(error);
  return {
    output: null,
    meta: {
      raw: lastRaw,
      usage,
      latencyMs: Date.now() - started,
      model: MODEL,
      attempts,
      error,
      busyLine: apiDown ? fillTemplate(busy[args.state.turn % busy.length], { honorific: args.honorific }) : null,
    },
  };
}

// ---------- Mock seller (no API key needed) ----------

function mockSellerTurn(
  config: SellerConfig,
  plan: TurnPlan,
  state: RoundState,
  honorific: Honorific,
  playerMessage: string,
  lang?: "id" | "en",
): LlmSellerOutput {
  const d = plan.decision;
  const mid = d.kind === "counter" ? Math.round((d.range[0] + d.range[1]) / 2 / config.priceStep) * config.priceStep : 0;
  const counter = d.kind === "counter" ? Math.min(d.range[1], Math.max(d.range[0], mid)) : d.kind === "deal" || d.kind === "callback" ? d.price : state.currentAsk;
  const lines =
    d.kind === "counter" ? config.fallbackLines.counter
    : d.kind === "deal" ? config.fallbackLines.deal
    : d.kind === "callback" ? config.fallbackLines.callback
    : d.kind === "let_go" ? config.fallbackLines.letGo
    : config.fallbackLines.goodbye;
  const friendly = /\b(bu|ibu|makasih|terima kasih|tolong|please|thanks|keluarga|anak|cucu|lama)\b/i.test(playerMessage);
  const rude = /\b(jelek|mahal banget|nipu|rip ?off|ugly|scam)\b/i.test(playerMessage);
  const perkNote = plan.notes.some((n) => n.includes("perk")) ? ` Bonus ${state.extras.at(-1)?.label.id} ya ✨` : "";
  return {
    reply: `[mock] ${fillTemplate(lines[state.turn % lines.length], { honorific, price: formatRupiah(counter) })}${perkNote}`,
    counter_offer: counter,
    mood_delta: rude ? -8 : friendly ? 4 : 0,
    tactics_detected: rude ? ["insult"] : friendly ? ["rapport"] : ["none"],
    player_language: lang ?? (/\b(the|please|price|how|you)\b/i.test(playerMessage) ? "en" : "id"),
  };
}
