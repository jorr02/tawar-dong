// Mode Juragan numbers in one place. Starting points, tuned in playtesting (see the design doc).

export const JURAGAN = {
  startingCash: 100_000,
  maxEnergy: 30,
  /** One energy point every 45 minutes: about one full tank per day. */
  refillSeconds: 45 * 60,
  energyCost: { quickTrade: 1, haggle: 3 },
  goal: { name: { id: "Motor matic bekas", en: "Used scooter" }, price: 10_000_000 },
  milestones: [250_000, 1_000_000, 5_000_000, 10_000_000],
  /** Seasons follow the calendar month in Jakarta time (UTC+7, no daylight saving). */
  seasonUtcOffsetHours: 7,
} as const;
