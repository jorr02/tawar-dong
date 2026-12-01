// A season = one calendar month in Jakarta time. Ids look like "2026-12".

import { JURAGAN } from "./config";

const OFFSET_MS = JURAGAN.seasonUtcOffsetHours * 3_600_000;

export type Season = { id: string; startsAt: Date; endsAt: Date };

/** The season a moment belongs to. */
export function seasonFor(now: Date): Season {
  const local = new Date(now.getTime() + OFFSET_MS); // Jakarta wall-clock, read with UTC getters
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth(); // 0-based
  const startsAt = new Date(Date.UTC(y, m, 1) - OFFSET_MS);
  const endsAt = new Date(Date.UTC(y, m + 1, 1) - OFFSET_MS);
  return { id: `${y}-${String(m + 1).padStart(2, "0")}`, startsAt, endsAt };
}
