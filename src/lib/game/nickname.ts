import { detectInjection } from "@/lib/engine/engine";

// The player's nickname goes into the seller's prompt ("You call the player …"), so it's
// treated like any other untrusted input: letters, numbers, spaces and a little punctuation
// only, short, and never something that looks like an instruction.

export const PRESET_HONORIFICS = ["Mas", "Mbak", "Kak"] as const;
export const DEFAULT_HONORIFIC = "Kak";
export const MAX_NICKNAME = 16;

export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== "string") return DEFAULT_HONORIFIC;
  const clean = raw
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N} .'-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NICKNAME)
    .trim();
  if (!clean || detectInjection(clean)) return DEFAULT_HONORIFIC;
  return clean;
}
