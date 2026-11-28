// The money guards. Everything the LLM proposes passes through here.

export const MOOD_DELTA_MIN = -15;
export const MOOD_DELTA_MAX = 10;

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Clamp a counter-offer into the allowed range and round it to the seller's price step,
 * without ever leaving the range or going below the absolute floor.
 *
 * Non-numbers, NaN, Infinity and negatives all end up inside [lo, hi].
 */
export function clampCounterOffer(
  proposed: unknown,
  range: [number, number],
  step: number,
  absoluteFloor: number,
): number {
  let [lo, hi] = range;
  lo = Math.max(lo, absoluteFloor);
  if (hi < lo) hi = lo;

  // Garbage in → hold the current ask (top of the range).
  const n = typeof proposed === "number" && Number.isFinite(proposed) ? proposed : hi;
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

  // Belt and braces: the floor is absolute.
  return Math.max(Math.round(value), absoluteFloor);
}

export function clampMoodDelta(proposed: unknown): number {
  const n = typeof proposed === "number" && Number.isFinite(proposed) ? Math.round(proposed) : 0;
  return clampNumber(n, MOOD_DELTA_MIN, MOOD_DELTA_MAX);
}

export function roundUpToStep(value: number, step: number): number {
  return step > 0 ? Math.ceil(value / step) * step : Math.ceil(value);
}
