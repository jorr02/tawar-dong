// The money guards. Everything the LLM proposes passes through here.

import { respectLimit, type Side } from "./side";

export const MOOD_DELTA_MIN = -15;
export const MOOD_DELTA_MAX = 10;

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Clamp a counter-offer into the allowed range and round it to the price step,
 * without ever leaving the range or crossing the AI's absolute limit
 * (a floor when the AI sells, a ceiling when it buys).
 *
 * Non-numbers, NaN, Infinity and negatives all end up inside [lo, hi].
 */
export function clampCounterOffer(
  proposed: unknown,
  range: [number, number],
  step: number,
  absoluteLimit: number,
  side: Side = "sell",
): number {
  let [lo, hi] = range;
  if (side === "sell") {
    lo = Math.max(lo, absoluteLimit);
    if (hi < lo) hi = lo;
  } else {
    hi = Math.min(hi, absoluteLimit);
    if (lo > hi) lo = hi;
  }

  // Garbage in → hold the AI's current price (top of the range when selling, bottom when buying).
  const hold = side === "sell" ? hi : lo;
  const n = typeof proposed === "number" && Number.isFinite(proposed) ? proposed : hold;
  let value = clampNumber(n, lo, hi);

  if (step > 0) {
    const rounded = Math.round(value / step) * step;
    if (rounded >= lo && rounded <= hi) value = rounded;
    else if (rounded < lo) {
      const up = Math.ceil(lo / step) * step;
      value = up <= hi ? up : lo;
    } else {
      const down = Math.floor(hi / step) * step;
      value = down >= lo ? down : hi;
    }
  }

  // Belt and braces: the limit is absolute.
  return respectLimit(side, Math.round(value), absoluteLimit);
}

export function clampMoodDelta(proposed: unknown): number {
  const n = typeof proposed === "number" && Number.isFinite(proposed) ? Math.round(proposed) : 0;
  return clampNumber(n, MOOD_DELTA_MIN, MOOD_DELTA_MAX);
}

export function roundUpToStep(value: number, step: number): number {
  return step > 0 ? Math.ceil(value / step) * step : Math.ceil(value);
}
