import { connection } from "next/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ensurePlayer, loadState } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /api/juragan/state → the signed-in player's wallet, energy and goal for this season.
export async function GET(request: Request) {
  // Always run per request: the answer depends on the player's session (and on env set after build).
  await connection();
  if (!juraganConfigured()) return Response.json({ configured: false }, { headers: NO_STORE });
  if (!rateLimit(`juragan-state:${clientIp(request)}`, 120).ok) {
    return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }
  const user = await currentUser();
  if (!user) return Response.json({ configured: true, signedIn: false }, { headers: NO_STORE });
  try {
    await ensurePlayer(user);
    const state = await loadState(user.id);
    if (!state) return Response.json({ error: "no_state" }, { status: 500, headers: NO_STORE });
    return Response.json({ configured: true, signedIn: true, state }, { headers: NO_STORE });
  } catch (err) {
    console.error("juragan state failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "db_error" }, { status: 500, headers: NO_STORE });
  }
}
