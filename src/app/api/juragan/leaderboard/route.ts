import { connection } from "next/server";
import { loadLeaderboard } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /api/juragan/leaderboard → this season's board (nicknames and net worth only).
export async function GET(request: Request) {
  await connection();
  if (!juraganConfigured()) return Response.json({ error: "not_configured" }, { status: 503, headers: NO_STORE });
  if (!rateLimit(`juragan-board:${clientIp(request)}`, 120).ok) return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401, headers: NO_STORE });
  try {
    return Response.json({ board: await loadLeaderboard(user.id) }, { headers: NO_STORE });
  } catch (err) {
    console.error("leaderboard failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "db_error" }, { status: 500, headers: NO_STORE });
  }
}
