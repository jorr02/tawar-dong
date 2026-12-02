import { z } from "zod";
import { acceptOrder, deliverOrder, loadState } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "private, no-store" };

const Body = z.object({
  action: z.enum(["accept", "deliver"]),
  id: z.string().regex(/^\d{4}-\d{2}-\d{2}-[0-2]$/),
});

// POST /api/juragan/order { action, id } → accept an order offer or deliver an accepted one.
export async function POST(request: Request) {
  if (!juraganConfigured()) return Response.json({ error: "not_configured" }, { status: 404, headers: NO_STORE });
  if (!rateLimit(`juragan-order:${clientIp(request)}`, 120).ok) return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401, headers: NO_STORE });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });
  try {
    const result = parsed.data.action === "accept" ? await acceptOrder(user.id, parsed.data.id) : await deliverOrder(user.id, parsed.data.id);
    const state = await loadState(user.id);
    return Response.json({ result, state }, { status: result.ok ? 200 : 409, headers: NO_STORE });
  } catch (err) {
    console.error("juragan order failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "db_error" }, { status: 500, headers: NO_STORE });
  }
}
