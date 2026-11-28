import { z } from "zod";
import { scoreRound } from "@/lib/engine/scoring";
import { generateDebrief } from "@/lib/llm/debrief";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getSellerConfig } from "@/lib/sellers";
import { openSession } from "@/lib/session";

const Body = z.object({ token: z.string().max(200_000), lang: z.enum(["id", "en"]).default("id") });

export async function POST(request: Request) {
  if (!rateLimit(`debrief:${clientIp(request)}`, 10).ok) {
    return Response.json({ error: "rate_limited", message: "Coach-nya lagi istirahat, coba lagi sebentar." }, { status: 429 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request", message: "Invalid request" }, { status: 400 });

  const session = await openSession(parsed.data.token);
  if (!session) return Response.json({ error: "bad_session", message: "Sesi habis." }, { status: 400 });
  if (session.state.status === "active") return Response.json({ error: "round_active", message: "Ronde belum selesai." }, { status: 409 });

  const config = getSellerConfig(session.state.sellerId);
  if (!config) return Response.json({ error: "not_found", message: "Seller not found" }, { status: 404 });

  const result = scoreRound(session.state, config, session.devPeek);
  const debrief = await generateDebrief({ config, state: session.state, transcript: session.transcript, result, lang: parsed.data.lang });
  return Response.json(debrief);
}
