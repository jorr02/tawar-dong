// Hidden cheat codes, typed anywhere like the classic console games did.
// Desktop: type the code while not focused in a text field.
// Phone: tap the monument on the city map five times to open a cheat prompt.

export type CheatId = "unlock_all";

export const CHEATS: Record<string, CheatId> = {
  hesoyam: "unlock_all",
};

const LONGEST = Math.max(...Object.keys(CHEATS).map((c) => c.length));

/** Keep only the last few typed letters. */
export function pushKey(buffer: string, key: string): string {
  if (!/^[a-z]$/i.test(key)) return buffer;
  return (buffer + key.toLowerCase()).slice(-LONGEST);
}

/** The cheat the buffer ends with, if any. */
export function matchCheat(buffer: string): CheatId | null {
  const lower = buffer.toLowerCase();
  for (const [code, id] of Object.entries(CHEATS)) {
    if (lower.endsWith(code)) return id;
  }
  return null;
}

/** For the typed prompt: exact match, ignoring case and spaces. */
export function cheatFromInput(input: string): CheatId | null {
  return CHEATS[input.replace(/\s+/g, "").toLowerCase()] ?? null;
}

// Window events so pages can react without sharing state.
export const CHEAT_UNLOCKED_EVENT = "tawar-dong:unlock-all";
export const OPEN_CHEAT_PROMPT_EVENT = "tawar-dong:open-cheat";
