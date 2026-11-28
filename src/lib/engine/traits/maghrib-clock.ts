import type { TraitContext, TraitHooks } from "../types";

// Bu Siti's hidden trait: "Mau Pulang Sebelum Maghrib".
// An in-game clock starts at 16:30 and moves 6 minutes per turn. As maghrib (18:00)
// approaches, her floor premium melts away, her concessions get bigger and she
// becomes eager to close. At 18:00 she packs up: last chance.

export const MAGHRIB_START = 16 * 60 + 30; // 16:30
export const MAGHRIB_TIME = 18 * 60; // 18:00
export const MINUTES_PER_TURN = 6;
export const EAGER_FROM = 17 * 60 + 30; // 17:30
export const MAGHRIB_HUNTER_FROM = 17 * 60 + 45; // 17:45

/** 1 at the start of the afternoon, 0 at maghrib. */
export function timeFactor(clockMinutes: number): number {
  const t = (MAGHRIB_TIME - clockMinutes) / (MAGHRIB_TIME - MAGHRIB_START);
  return Math.min(1, Math.max(0, t));
}

function clock(ctx: TraitContext): number {
  return ctx.state.clockMinutes ?? MAGHRIB_START;
}

export const maghribClock: TraitHooks = {
  id: "maghrib_clock",

  init(state, config) {
    state.clockMinutes = config.startClockMinutes ?? MAGHRIB_START;
  },

  onTurnStart(ctx) {
    ctx.state.clockMinutes = clock(ctx) + MINUTES_PER_TURN;
  },

  adjustFloor(floor, ctx) {
    const base = ctx.state.baseFloor;
    return base + (floor - base) * timeFactor(clock(ctx));
  },

  adjustConcession(pct, ctx) {
    // Up to 2× bigger steps as maghrib nears.
    return pct * (1 + (1 - timeFactor(clock(ctx))));
  },

  isEager(ctx) {
    return clock(ctx) >= EAGER_FROM;
  },

  isFinalTurn(ctx) {
    return clock(ctx) >= MAGHRIB_TIME ? "maghrib" : null;
  },
};
