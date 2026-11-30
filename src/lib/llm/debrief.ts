import "server-only";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { formatRupiah } from "@/lib/engine/price-parse";
import { sideOf } from "@/lib/engine/side";
import type { RoundResult } from "@/lib/engine/scoring";
import type { RoundState, SellerConfig, Tactic } from "@/lib/engine/types";
import type { Debrief, DebriefResponse, TranscriptEntry } from "@/lib/game/types";
import { describeError, getClient, isMockMode, MODEL } from "./client";
import { buildDebriefSystemPrompt, buildDebriefUserPrompt } from "./prompts";

export const DebriefSchema = z.object({
  headline: z.string(),
  key_moments: z.array(z.object({ turn: z.number().int(), tactic: z.string(), comment: z.string() })),
  concepts: z.array(z.string()),
  tip: z.string(),
});

export async function generateDebrief(args: {
  config: SellerConfig;
  state: RoundState;
  transcript: TranscriptEntry[];
  result: RoundResult;
  lang: "id" | "en";
}): Promise<DebriefResponse> {
  const started = Date.now();
  if (!isMockMode()) {
    try {
      const response = await getClient().messages.parse({
        model: MODEL,
        max_tokens: 4000,
        system: buildDebriefSystemPrompt(args.lang),
        messages: [{ role: "user", content: buildDebriefUserPrompt(args) }],
        output_config: { effort: "medium", format: zodOutputFormat(DebriefSchema) },
      });
      if (response.stop_reason !== "refusal" && response.parsed_output) {
        return {
          debrief: sanitizeDebrief(response.parsed_output, args.state.turn),
          generatedBy: "claude",
          dev: {
            usage: { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens },
            latencyMs: Date.now() - started,
            model: MODEL,
          },
        };
      }
    } catch (err) {
      console.error("debrief failed:", describeError(err));
    }
  }
  return { debrief: fallbackDebrief(args), generatedBy: "fallback", dev: { usage: null, latencyMs: Date.now() - started, model: isMockMode() ? "mock" : MODEL } };
}

function sanitizeDebrief(d: Debrief, maxTurn: number): Debrief {
  return {
    headline: d.headline.slice(0, 200),
    key_moments: d.key_moments
      .filter((m) => m.turn >= 0 && m.turn <= maxTurn)
      .slice(0, 6)
      .map((m) => ({ turn: m.turn, tactic: m.tactic.slice(0, 40), comment: m.comment.slice(0, 300) })),
    concepts: d.concepts.slice(0, 5).map((c) => c.slice(0, 40)),
    tip: d.tip.slice(0, 300),
  };
}

/** Deterministic debrief built from the engine log, used without an API key or when the API fails. */
export function fallbackDebrief(args: { config: SellerConfig; state: RoundState; transcript: TranscriptEntry[]; result: RoundResult; lang: "id" | "en" }): Debrief {
  const { state, transcript, result, lang, config } = args;
  const id = lang === "id";
  const moments: Debrief["key_moments"] = [];

  const first = state.playerOffers[0];
  const firstTurn = transcript.find((e) => e.role === "player" && e.offer)?.turn;
  if (first && firstTurn) {
    const pct = Math.round((first / state.openingPrice) * 100);
    const insult = config.pride && first < config.pride.insultRatio * state.openingPrice;
    const buying = sideOf(config) === "buy";
    const verdict = buying
      ? pct >= 140
        ? id ? "Anchor tinggi yang berani: tawaran dia jadi ketarik naik." : "A bold high anchor that pulled her bid up."
        : id ? "Anchor-nya kurang tinggi, ruang naiknya jadi sempit." : "Not much of a high anchor, so there was little room to climb."
      : insult
      ? id
        ? "Kerendahan! Buat penjual yang gengsian, ini penghinaan, bukan anchor."
        : "Too low: for a proud seller that's an insult, not an anchor."
      : pct <= 55
        ? id ? "Anchor yang berani, bagus!" : "A bold anchor, nice."
        : id ? "Anchor-nya kurang rendah, ruang tawarnya jadi sempit." : "Not much of an anchor, so it left little room.";
    moments.push({
      turn: firstTurn,
      tactic: buying ? "high_anchor" : insult ? "insult" : "lowball_anchor",
      comment: id
        ? `Tawaran pertama ${formatRupiah(first)} (${pct}% dari harga buka). ${verdict}`
        : `First offer ${formatRupiah(first)} (${pct}% of the opening). ${verdict}`,
    });
  }
  const rapport = transcript.find((e) => e.role === "player" && e.tactics?.includes("rapport"));
  if (rapport) {
    moments.push({
      turn: rapport.turn,
      tactic: "rapport",
      comment: id ? "Ngobrol santai bikin mood penjual naik dan dia lebih mau turun harga." : "Friendly small talk lifted the seller's mood and made her more willing to move.",
    });
  }
  const walk = transcript.find((e) => e.role === "player" && e.action === "walk_away");
  if (walk) {
    moments.push({
      turn: walk.turn,
      tactic: "walk_away_threat",
      comment: state.flags.callbackOffered
        ? id ? "Pura-pura pergi berhasil: dia manggil balik dengan harga lebih rendah." : "The walk-away worked: she called you back with a lower price."
        : id ? "Pergi terlalu cepat: tawaranmu masih terlalu jauh dari harga terendahnya." : "You walked too early: your offer was still too far from her lowest price.",
    });
  }

  const tactics = new Set<Tactic>(transcript.flatMap((e) => e.tactics ?? []));
  const concepts = ["Anchoring"];
  if (walk) concepts.push("BATNA");
  if (tactics.has("rapport")) concepts.push("Rapport");
  if (config.traits.includes("maghrib_clock")) concepts.push(id ? "Tekanan waktu" : "Time pressure");
  if (config.traits.includes("bundle")) concepts.push("Bundling");
  if (config.traits.includes("pride")) concepts.push(id ? "Konsesi beralasan" : "Justified concessions");
  if (config.traits.includes("non_price")) concepts.push(id ? "Negosiasi non-harga" : "Non-price negotiation");
  if (config.traits.includes("multi_issue")) concepts.push("Logrolling", id ? "Gertakan & BATNA" : "Bluffs & BATNA");

  const pctCaptured = Math.round((result.discountCaptured ?? 0) * 100);
  const sellingToAi = sideOf(config) === "buy";
  const headline =
    result.outcome !== "deal"
      ? id ? "Nggak jadi deal kali ini." : "No deal this time."
      : sellingToAi
        ? id
          ? `Nilai deal ${formatRupiah(result.effectivePrice!)}/pcs: ${pctCaptured}% dari nilai terbaik yang mungkin.${result.overBudget ? " Tapi itu di bawah minimum kamu: rugi." : ""}`
          : `Deal value ${formatRupiah(result.effectivePrice!)}/pc: ${pctCaptured}% of the best possible.${result.overBudget ? " But that's below your minimum: a loss." : ""}`
        : id
          ? `Deal di ${formatRupiah(result.effectivePrice!)}${result.extrasValue ? " (harga efektif)" : ""}: kamu dapat ${pctCaptured}% dari diskon maksimal.`
          : `Deal at ${formatRupiah(result.effectivePrice!)}${result.extrasValue ? " (effective)" : ""}: you captured ${pctCaptured}% of the possible discount.`;

  return {
    headline,
    key_moments: moments,
    concepts,
    tip: config.debriefTip[lang],
  };
}
