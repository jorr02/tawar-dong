import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { BadgeId, Grade, RoundResult } from "@/lib/engine/scoring";
import { serverSecret } from "@/lib/session";

// Share links carry a small, signed summary of a finished round. The signature means a
// share card can only show a result the server actually scored (no hand-made "S" cards).
// It's not secret (anyone with the link can read it), just tamper-proof.

export type SharePayload = {
  v: 1;
  s: string; // seller id
  o: "deal" | "no_deal";
  g: Grade | null;
  f: number | null; // final price
  e: number | null; // effective price / deal value
  c: number | null; // % of the best possible
  b: BadgeId[];
  r: string | null; // end reason
  u: boolean; // unranked
};

function sign(data: string): string {
  return createHmac("sha256", `${serverSecret()}:share`).update(data).digest("base64url").slice(0, 32);
}

export function makeShareToken(sellerId: string, result: RoundResult): string {
  const payload: SharePayload = {
    v: 1,
    s: sellerId,
    o: result.outcome,
    g: result.grade,
    f: result.finalPrice,
    e: result.effectivePrice,
    c: result.discountCaptured === null ? null : Math.round(result.discountCaptured * 100),
    b: result.badges,
    r: result.endReason,
    u: result.unranked,
  };
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${sign(data)}`;
}

export function readShareToken(token: string | null | undefined): SharePayload | null {
  if (!token || token.length > 2000) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = sign(data);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as SharePayload;
    return payload.v === 1 ? payload : null;
  } catch {
    return null;
  }
}
