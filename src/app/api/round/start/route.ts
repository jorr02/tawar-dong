import { z } from "zod";
import { createRound, fillTemplate, greetingFor } from "@/lib/engine/engine";
import { sanitizeNickname } from "@/lib/game/nickname";
import type { StartResponse } from "@/lib/game/types";
import { publicView } from "@/lib/game/view";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { getSellerConfig } from "@/lib/sellers";
import { sealSession } from "@/lib/session";

const Body = z.object({
  sellerId: z.string().max(40),
  honorific: z.string().max(60).optional(),
  lang: z.enum(["id", "en"]).default("id"),
});

export async function POST(request: Request) {
  if (!rateLimit(`start:${clientIp(request)}`, 30).ok) {
    return Response.json({ error: "rate_limited", message: "Pelan-pelan dulu, pasarnya rame banget. Coba lagi sebentar ya." }, { status: 429 });
  }
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request", message: "Invalid request" }, { status: 400 });

  const config = getSellerConfig(parsed.data.sellerId);
  if (!config) return Response.json({ error: "not_found", message: "Seller not found" }, { status: 404 });

  const honorific = sanitizeNickname(parsed.data.honorific);
  const state = createRound(config);
  const transcript = [{ role: "seller" as const, text: fillTemplate(greetingFor(config, parsed.data.lang), { honorific }), turn: 0 }];
  const token = await sealSession({ v: 1, state, transcript, honorific, devPeek: false });

  const body: StartResponse = { token, honorific, view: publicView(state, false), transcript };
  return Response.json(body);
}
