import { z } from "zod";
import { MAX_MESSAGE_CHARS, planTurn, resolveTurn } from "@/lib/engine/engine";
import { formatRupiah } from "@/lib/engine/price-parse";
import { scoreRound } from "@/lib/engine/scoring";
import type { DevTurnInfo, TranscriptEntry, TurnResponse } from "@/lib/game/types";
import { buildReveal, publicView } from "@/lib/game/view";
import { generateSellerTurn } from "@/lib/llm/seller-turn";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { haggleConfig } from "@/lib/juragan/haggle";
import { haggleOutcome, hagglePoints } from "@/lib/juragan/relations";
import { loadState, relate, trade } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";
import { getSellerConfig } from "@/lib/sellers";
import { openSession, sealSession } from "@/lib/session";
import { makeShareToken } from "@/lib/share";

const TURNS_PER_10_MIN = 30;

const Body = z.object({
  token: z.string().max(200_000),
  message: z.string().max(MAX_MESSAGE_CHARS).default(""),
  action: z.enum(["message", "offer", "walk_away", "accept", "bundle"]),
  offer: z.number().int().positive().max(1_000_000_000).nullable().optional(),
  terms: z.record(z.string().max(20), z.string().max(20)).optional(),
  dev: z.boolean().optional(),
  lang: z.enum(["id", "en"]).default("id"),
});

const ACTION_NOTES = {
  walk_away: "The player pretends to walk away from your stall.",
  accept: "The player accepts your current price.",
  bundle: "The player asks about a bundle deal.",
} as const;

export async function POST(request: Request) {
  const limit = rateLimit(`turn:${clientIp(request)}`, TURNS_PER_10_MIN);
  if (!limit.ok) {
    return Response.json(
      { error: "rate_limited", message: "Pasarnya lagi rame banget, istirahat dulu sebentar ya." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request", message: "Pesan terlalu panjang atau tidak valid." }, { status: 400 });
  const body = parsed.data;

  const session = await openSession(body.token);
  if (!session) return Response.json({ error: "bad_session", message: "Sesi habis. Mulai lagi ya." }, { status: 400 });
  if (session.state.status !== "active") return Response.json({ error: "round_over", message: "Ronde sudah selesai." }, { status: 409 });

  // Mode Juragan haggles carry their ticket in the sealed token; only its owner can play it.
  const ticket = session.juragan;
  if (ticket) {
    const user = juraganConfigured() ? await currentUser() : null;
    if (!user || user.id !== ticket.userId) {
      return Response.json({ error: "bad_session", message: "Masuk dulu ya." }, { status: 403 });
    }
  }
  const config = ticket ? haggleConfig(ticket) : getSellerConfig(session.state.sellerId);
  if (!config) return Response.json({ error: "not_found", message: "Seller not found" }, { status: 404 });

  const message = body.message.trim();
  if (body.action === "message" && !message) return Response.json({ error: "bad_request", message: "Pesan kosong." }, { status: 400 });

  // No "Under the hood" peeking in Mode Juragan: it would show the secret limit with real money on it.
  const showDev = Boolean(body.dev) && !ticket;
  const devPeek = session.devPeek || showDev;

  // 1. Engine decides what the seller may do.
  const { state: planned, plan } = planTurn(session.state, config, {
    message,
    action: body.action,
    offer: body.offer ?? null,
    terms: body.terms,
  });

  // Juragan buying: never offer or accept more than the wallet holds for the whole quantity.
  // Checked before the AI replies, and the turn isn't used up.
  if (ticket && ticket.side === "buy") {
    const d = plan.decision;
    const committed = [plan.playerOffer, d.kind === "deal" ? d.price : null].filter((v): v is number => v !== null);
    const tooMuch = committed.find((price) => price * ticket.qty > ticket.cash);
    if (tooMuch !== undefined) {
      const total = formatRupiah(tooMuch * ticket.qty);
      const cash = formatRupiah(ticket.cash);
      const message =
        body.lang === "en"
          ? `That's ${total} for ${ticket.qty} pcs, but your wallet has ${cash}. Offer lower.`
          : `Itu ${total} buat ${ticket.qty} pcs, uangmu cuma ${cash}. Tawar lebih rendah ya.`;
      return Response.json({ error: "no_cash", message }, { status: 409 });
    }
  }

  // 2. Claude writes the dialogue inside those limits.
  const { output, meta } = await generateSellerTurn({
    config,
    state: planned,
    plan,
    transcript: session.transcript,
    playerMessage: message,
    actionNote: body.action in ACTION_NOTES ? ACTION_NOTES[body.action as keyof typeof ACTION_NOTES] : undefined,
    honorific: session.honorific,
    lang: body.lang,
  });

  // API is down: don't burn the player's turn. Same token, in-character "busy" line.
  if (!output && meta.busyLine) {
    console.error("seller turn failed:", meta.error);
    return Response.json({ error: "busy", message: meta.busyLine }, { status: 503 });
  }

  // 3. Engine validates, clamps and applies.
  const outcome = resolveTurn(planned, config, plan, output, session.honorific);

  const player: TranscriptEntry = {
    role: "player",
    text: message,
    turn: plan.turn,
    action: body.action,
    offer: plan.playerOffer,
    tactics: outcome.applied.tactics,
  };
  const seller: TranscriptEntry = {
    role: "seller",
    text: outcome.sellerReply,
    turn: plan.turn,
    fallback: outcome.applied.usedFallback || undefined,
    callback: plan.decision.kind === "callback" || undefined,
    interest: plan.quality !== "normal" ? plan.quality : undefined,
  };
  const transcript = [...session.transcript, player, seller];
  const state = outcome.state;
  const over = state.status !== "active";
  const result = over ? scoreRound(state, config, devPeek) : null;

  const token = await sealSession({ ...session, state, transcript, devPeek });

  // A Juragan deal moves the money and goods now, at the agreed price (energy was paid at the start).
  let juragan: TurnResponse["juragan"];
  if (ticket && over) {
    let settled = null;
    if (state.status === "deal" && state.finalPrice !== null) {
      try {
        settled = await trade({
          userId: ticket.userId,
          key: `haggle-deal:${ticket.key}`,
          placeId: ticket.place,
          item: ticket.item,
          qty: ticket.qty,
          side: ticket.side,
          haggled: { unitPrice: state.finalPrice, day: ticket.day },
        });
      } catch (err) {
        console.error("haggle settle failed:", err instanceof Error ? err.message : err);
        settled = { ok: false as const, error: "no_state" as const };
      }
    }
    // Langganan: a friendly deal builds the relationship; walking out or wearing them out costs it.
    // If the deal couldn't settle (e.g. not enough money any more), nothing changes.
    const outcome = settled && !settled.ok ? null : haggleOutcome(state.status, state.endReason);
    if (outcome) {
      await relate({
        userId: ticket.userId,
        placeId: ticket.place,
        key: `haggle-end:${ticket.key}`,
        points: hagglePoints(outcome, state.mood),
        deal: outcome === "deal",
        haggle: true,
        side: ticket.side,
        item: ticket.item,
        qty: ticket.qty,
        price: state.finalPrice ?? state.currentAsk,
        outcome,
      }).catch((err) => console.error("relate failed:", err instanceof Error ? err.message : err));
    }
    const fresh = await loadState(ticket.userId).catch(() => null);
    juragan = { trade: settled, state: fresh };
  }

  const dev: DevTurnInfo | null = showDev
    ? {
        turn: plan.turn,
        decision: plan.decision,
        dynamicFloor: plan.dynamicFloor,
        maxStep: Math.round(plan.maxStep),
        playerOffer: plan.playerOffer,
        rawLlm: meta.raw,
        clamped: {
          counterOffer: outcome.applied.counterOffer,
          llmCounterOffer: outcome.applied.llmCounterOffer,
          moodDelta: outcome.applied.moodDelta,
          llmMoodDelta: outcome.applied.llmMoodDelta,
        },
        mood: state.mood,
        patience: state.patience,
        tactics: outcome.applied.tactics,
        usedFallback: outcome.applied.usedFallback,
        replyRejected: outcome.applied.replyRejected,
        quality: plan.quality,
        qualityReasons: plan.qualityReasons,
        usage: meta.usage,
        latencyMs: meta.latencyMs,
        model: meta.model,
        attempts: meta.attempts,
        error: meta.error,
      }
    : null;

  const response: TurnResponse = {
    token,
    view: publicView(state, devPeek),
    player,
    seller,
    result,
    reveal: over && !ticket ? buildReveal(state, config, body.lang) : null,
    share: result && !ticket ? makeShareToken(config.id, result) : null,
    dev,
    juragan,
  };
  return Response.json(response);
}
