import { connection } from "next/server";
import { z } from "zod";
import { createRound, fillTemplate, greetingFor } from "@/lib/engine/engine";
import { sanitizeNickname } from "@/lib/game/nickname";
import type { StartResponse } from "@/lib/game/types";
import { publicView } from "@/lib/game/view";
import { JURAGAN } from "@/lib/juragan/config";
import { canHaggle, haggleConfig, type HaggleTicket } from "@/lib/juragan/haggle";
import { ITEMS, marketDay, placeById, usageKey, type ItemId } from "@/lib/juragan/market";
import { EMPTY_RELATION, memoryNote, stockBonus } from "@/lib/juragan/relations";
import { seasonFor } from "@/lib/juragan/season";
import { applyAction, ensurePlayer, loadState, type JuraganState } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { sealSession } from "@/lib/session";

const NO_STORE = { "Cache-Control": "private, no-store" };

const Body = z.object({
  key: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
  place: z.string().max(40),
  item: z.string().max(40),
  qty: z.number().int().min(1).max(100),
  side: z.enum(["buy", "sell"]),
  honorific: z.string().max(60).optional(),
  lang: z.enum(["id", "en"]).default("id"),
});

export type HaggleStartError = "no_energy" | "no_cash" | "limit" | "no_stock" | "used" | "not_traded_here" | "signed_out" | "error";
export type HaggleStartResponse = (StartResponse & { ok: true; state: JuraganState }) | { ok: false; error: HaggleStartError; state?: JuraganState | null };

function fail(error: HaggleStartError, status: number, state?: JuraganState | null) {
  return Response.json({ ok: false, error, state } satisfies HaggleStartResponse, { status, headers: NO_STORE });
}

// POST /api/juragan/haggle → pay ⚡3 and open a haggle ("Tawar") at today's market price.
// The haggle itself then runs through /api/round/turn like story mode; a deal settles there.
export async function POST(request: Request) {
  await connection();
  if (!juraganConfigured()) return fail("error", 503);
  if (!rateLimit(`juragan-haggle:${clientIp(request)}`, 40).ok) return fail("error", 429);
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !(parsed.data.item in ITEMS)) return fail("error", 400);
  const body = parsed.data;
  const item = body.item as ItemId;
  if (!canHaggle(body.place, item, body.side)) return fail("not_traded_here", 400);

  const user = await currentUser();
  if (!user) return fail("signed_out", 401);

  try {
    await ensurePlayer(user);
    const now = new Date();
    const day = marketDay(now);
    const before = await loadState(user.id, now);
    if (!before) return fail("error", 500);

    // Check what we can before charging energy, so a doomed haggle doesn't cost anything.
    const place = placeById(body.place)!;
    const listing = place.listings.find((l) => l.item === item)!;
    const rel = before.relations[place.id] ?? EMPTY_RELATION;
    const left = listing.perDay + stockBonus(rel.points, item) - (before.usage[usageKey(place.id, item, body.side)] ?? 0);
    if (left < body.qty) return fail("limit", 409, before);
    const ticketBase = { place: place.id, item, side: body.side, qty: body.qty, day, points: rel.points, memory: memoryNote(rel) };
    const config = haggleConfig(ticketBase);
    if (!config) return fail("not_traded_here", 400, before);
    if (body.side === "sell" && (before.inventory.find((i) => i.item === item)?.qty ?? 0) < body.qty) return fail("no_stock", 409, before);
    // Buying: you need about the opening price in your wallet (haggling can only make it cheaper).
    if (body.side === "buy" && before.cash < Math.ceil(config.openingPrice * body.qty * 0.8)) return fail("no_cash", 409, before);

    const paid = await applyAction({
      userId: user.id,
      key: `haggle:${body.key}`,
      cashDelta: 0,
      energyCost: JURAGAN.energyCost.haggle,
      reason: "haggle",
      meta: { ...ticketBase },
      now,
    });
    if (!paid.ok) return fail(paid.error === "no_energy" ? "no_energy" : "error", 409, before);
    // Same key again (refresh, double tap): that haggle was already paid for and started.
    if (paid.duplicate) return fail("used", 409, before);

    const ticket: HaggleTicket = { userId: user.id, season: seasonFor(now).id, key: body.key, cash: before.cash, ...ticketBase };
    const honorific = sanitizeNickname(body.honorific);
    const state = createRound(config);
    const transcript = [{ role: "seller" as const, text: fillTemplate(greetingFor(config, body.lang), { honorific }), turn: 0 }];
    const token = await sealSession({ v: 1, state, transcript, honorific, devPeek: false, juragan: ticket });
    const after = (await loadState(user.id)) ?? before;
    return Response.json(
      { ok: true, token, honorific, view: publicView(state, false), transcript, state: after } satisfies HaggleStartResponse,
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("haggle start failed:", err instanceof Error ? err.message : err);
    return fail("error", 500);
  }
}
