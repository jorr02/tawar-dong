// Which side of the deal the AI character is on.
//
//   "sell": the AI sells, its price starts high and concedes DOWN; its limit is a floor.
//   "buy":  the AI buys (boss level), its price starts low and concedes UP; its limit is a ceiling.
//
// The engine keeps the same field names for both (currentAsk = the AI's current price,
// baseFloor = the AI's secret limit) and uses these helpers for every comparison.

import type { SellerConfig } from "./types";

export type Side = "sell" | "buy";

export function sideOf(config: Pick<SellerConfig, "side">): Side {
  return config.side ?? "sell";
}

/** Is price `a` at least as good for the AI as price `b`? */
export function aiPrefers(side: Side, a: number, b: number): boolean {
  return side === "sell" ? a >= b : a <= b;
}

/** Move the AI's price toward the player by `amount`. */
export function concede(side: Side, price: number, amount: number): number {
  return side === "sell" ? price - amount : price + amount;
}

/** Keep a price on the AI's side of its limit. */
export function respectLimit(side: Side, price: number, limit: number): number {
  return side === "sell" ? Math.max(price, limit) : Math.min(price, limit);
}

/** Round to the price step in the AI's favour. */
export function roundForAi(side: Side, price: number, step: number): number {
  if (step <= 0) return Math.round(price);
  return side === "sell" ? Math.ceil(price / step) * step : Math.floor(price / step) * step;
}

/** The better price for the player of the two. */
export function bestForPlayer(side: Side, a: number, b: number): number {
  return side === "sell" ? Math.min(a, b) : Math.max(a, b);
}
