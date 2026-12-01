import { z } from "zod";
import { ITEMS, type ItemId } from "@/lib/juragan/market";
import { loadState, trade } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "private, no-store" };

const Body = z.object({
  // One id per tap, made in the browser: a retried request can't trade twice.
  key: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
  place: z.string().max(40),
  item: z.string().refine((v): v is ItemId => v in ITEMS),
  qty: z.number().int().min(1).max(100),
  side: z.enum(["buy", "sell"]),
});

// POST /api/juragan/trade → a quick trade at today's posted price; returns the new state.
export async function POST(request: Request) {
  if (!juraganConfigured()) return Response.json({ error: "not_configured" }, { status: 404, headers: NO_STORE });
  if (!rateLimit(`juragan-trade:${clientIp(request)}`, 120).ok) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401, headers: NO_STORE });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });

  try {
    const result = await trade({
      userId: user.id,
      key: `trade:${parsed.data.key}`,
      placeId: parsed.data.place,
      item: parsed.data.item as ItemId,
      qty: parsed.data.qty,
      side: parsed.data.side,
    });
    const state = await loadState(user.id);
    return Response.json({ result, state }, { status: result.ok ? 200 : 409, headers: NO_STORE });
  } catch (err) {
    console.error("juragan trade failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "db_error" }, { status: 500, headers: NO_STORE });
  }
}
