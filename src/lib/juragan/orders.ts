// Mode Juragan orders ("pesanan"): every pasar pagi each player gets three order offers from
// buyers, generated from (player, day) so nothing has to be stored until you act on one.
//  * small: due at the next pasar pagi · medium: 2 days · big: 3 days
//  * pays ~20% over that buyer's posted price that day, and doesn't use their daily demand
//  * accept (free, max 3 open) → deliver from your gudang (⚡1, +3 langganan)
//  * miss the deadline of an accepted order → −3 langganan with that buyer
// Accepting and delivering are ledger lines (keys "order-accept:<id>" and "order:<id>").
import { ITEMS, PLACES, seeded, unitPrice, type ItemId } from "./market";

export type OrderTier = "small" | "medium" | "big";

export type Order = {
  /** "<market day>-<0|1|2>" */
  id: string;
  day: string;
  tier: OrderTier;
  place: string;
  item: ItemId;
  qty: number;
  unitPrice: number;
  total: number;
  /** ISO time the order must be delivered by. */
  dueAt: string;
};

export type OrderStatus = "offered" | "accepted" | "delivered" | "missed" | "expired";
export type OrderView = Order & { status: OrderStatus };

export const ORDER_PREMIUM = 1.2;
export const MAX_OPEN_ORDERS = 3;
export const ORDER_LOOKBACK_DAYS = 3;

const TIERS: { tier: OrderTier; min: number; max: number; days: number }[] = [
  { tier: "small", min: 150_000, max: 400_000, days: 1 },
  { tier: "medium", min: 600_000, max: 1_500_000, days: 2 },
  { tier: "big", min: 2_000_000, max: 5_000_000, days: 3 },
];

const ID_RE = /^(\d{4}-\d{2}-\d{2})-([0-2])$/;

/** When a market day starts: 05:00 WIB. */
export function dayStart(day: string): number {
  return Date.parse(`${day}T05:00:00+07:00`);
}

export function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function roundPrice(v: number): number {
  return v >= 1_000_000 ? Math.round(v / 10_000) * 10_000 : Math.round(v / 1_000) * 1_000;
}

/** The three order offers a player gets on a market day. Same inputs, same orders. */
export function ordersFor(playerId: string, day: string): Order[] {
  const buyers = PLACES.filter((p) => p.kind === "buyer");
  return TIERS.map((t, n) => {
    const r = (salt: string) => seeded(`${playerId}|${day}|${n}|${salt}`);
    // Items a buyer wants whose single unit fits the tier; pick one by the seed.
    const options = buyers.flatMap((p) =>
      p.listings
        .map((l) => ({ place: p, item: l.item, unit: roundPrice(unitPrice(day, p, l.item)! * ORDER_PREMIUM) }))
        .filter((o) => o.unit <= t.max),
    );
    const pick = options[Math.floor(r("pick") * options.length)];
    const target = t.min + (t.max - t.min) * r("size");
    const qty = Math.max(1, Math.min(20, Math.round(target / pick.unit)));
    return {
      id: `${day}-${n}`,
      day,
      tier: t.tier,
      place: pick.place.id,
      item: pick.item,
      qty,
      unitPrice: pick.unit,
      total: pick.unit * qty,
      dueAt: new Date(dayStart(day) + t.days * 86_400_000).toISOString(),
    };
  });
}

/** Rebuild one order from its id (the browser only ever sends the id). */
export function orderById(playerId: string, id: string): Order | null {
  const m = ID_RE.exec(id);
  if (!m) return null;
  const order = ordersFor(playerId, m[1])[Number(m[2])];
  return order && order.item in ITEMS ? order : null;
}

/**
 * What the player sees: today's offers, plus orders from the last few days they accepted.
 * `accepted` and `delivered` are order ids taken from the ledger.
 */
export function orderBoard(playerId: string, today: string, now: Date, accepted: Set<string>, delivered: Set<string>): OrderView[] {
  const out: OrderView[] = [];
  for (let back = ORDER_LOOKBACK_DAYS; back >= 0; back--) {
    const day = shiftDay(today, -back);
    for (const o of ordersFor(playerId, day)) {
      const due = now.getTime() >= Date.parse(o.dueAt);
      let status: OrderStatus;
      if (delivered.has(o.id)) status = "delivered";
      else if (accepted.has(o.id)) status = due ? "missed" : "accepted";
      else if (day === today) status = "offered";
      else continue; // an old offer nobody took: gone
      out.push({ ...o, status });
    }
  }
  const rank: Record<OrderStatus, number> = { accepted: 0, offered: 1, delivered: 2, missed: 3, expired: 4 };
  return out.sort((a, b) => rank[a.status] - rank[b.status] || a.dueAt.localeCompare(b.dueAt));
}

export function openOrders(board: OrderView[]): number {
  return board.filter((o) => o.status === "accepted").length;
}
