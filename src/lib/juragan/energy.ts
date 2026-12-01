// Energy refills by 1 point every `refillSeconds`, up to `max`. It's stored as a value plus the
// time it was last counted; this counts it up to "now". The same formula runs inside the
// database function juragan_apply (supabase/migrations/0001_juragan_foundations.sql), which is
// what actually spends energy. This copy is for showing the bar and the countdown.

import { JURAGAN } from "./config";

export type EnergyNow = {
  energy: number;
  /** When the next point arrives, or null when the tank is full. */
  nextRefillAt: Date | null;
  /** The new "last counted" time to store if energy is spent now. */
  anchor: Date;
};

export function energyNow(
  stored: number,
  updatedAt: Date,
  now: Date,
  max: number = JURAGAN.maxEnergy,
  refillSeconds: number = JURAGAN.refillSeconds,
): EnergyNow {
  if (stored >= max) return { energy: stored, nextRefillAt: null, anchor: now };
  const elapsed = Math.max(0, Math.floor((now.getTime() - updatedAt.getTime()) / 1000));
  const gained = Math.floor(elapsed / refillSeconds);
  const energy = Math.min(max, stored + gained);
  if (energy >= max) return { energy, nextRefillAt: null, anchor: now };
  const anchor = new Date(updatedAt.getTime() + gained * refillSeconds * 1000);
  return { energy, nextRefillAt: new Date(anchor.getTime() + refillSeconds * 1000), anchor };
}
