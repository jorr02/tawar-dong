import { z } from "zod";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { renamePlayer } from "@/lib/juragan/store";
import { currentUser, juraganConfigured } from "@/lib/juragan/supabase";

const Body = z.object({ displayName: z.string().min(1).max(40) });

// POST /api/juragan/profile { displayName } → change the name shown in Mode Juragan.
export async function POST(request: Request) {
  if (!juraganConfigured()) return Response.json({ error: "not_configured" }, { status: 404 });
  if (!rateLimit(`juragan-profile:${clientIp(request)}`, 20).ok) return Response.json({ error: "rate_limited" }, { status: 429 });
  const user = await currentUser();
  if (!user) return Response.json({ error: "signed_out" }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const name = await renamePlayer(user.id, parsed.data.displayName);
  if (!name) return Response.json({ error: "bad_name" }, { status: 400 });
  return Response.json({ displayName: name });
}
