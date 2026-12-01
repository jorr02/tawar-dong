import "server-only";
import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import type { Honorific, RoundState } from "@/lib/engine/types";
import type { TranscriptEntry } from "@/lib/game/types";
import type { HaggleTicket } from "@/lib/juragan/haggle";

// Round state travels with the client as an encrypted token (JWE, A256GCM).
// Encrypted, not just signed, because it contains the secret floor price.
// This works on Vercel's stateless functions without a database, and the client
// can't read or edit the state or the transcript.

export type Session = {
  v: 1;
  state: RoundState;
  transcript: TranscriptEntry[];
  honorific: Honorific;
  /** The dev panel was opened during this round: unranked. */
  devPeek: boolean;
  /** Mode Juragan haggle: who is haggling, for what; a deal settles to their wallet. */
  juragan?: HaggleTicket;
};

const DEV_FALLBACK_SECRET = "tawar-dong-local-dev-secret-do-not-use-in-prod";

export function serverSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET is not set");
  return DEV_FALLBACK_SECRET;
}

function key(): Uint8Array {
  return new Uint8Array(createHash("sha256").update(serverSecret()).digest());
}

export async function sealSession(session: Session): Promise<string> {
  return new EncryptJWT({ s: session })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .encrypt(key());
}

export async function openSession(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtDecrypt(token, key());
    const s = payload.s as Session | undefined;
    return s && s.v === 1 ? s : null;
  } catch {
    return null;
  }
}
