// Mode Juragan market: items, places (sellers and buyers) and today's prices.
//
// Pure and deterministic, so the server and the browser compute the same numbers:
//  * Prices are shared by everyone and change once a day at 05:00 WIB (pasar pagi), drifting
//    up to ±10% from each place's usual price, seeded by the date.
//  * Stock (what a seller has) and demand (what a buyer still wants) are per player per day;
//    the server counts what you already used today from the ledger.
// Numbers are starting points for playtesting.

export type ItemId =
  | "kaos"
  | "powerbank"
  | "helm"
  | "kemeja_batik"
  | "setelan_linen"
  | "earbuds"
  | "gulungan_kain"
  | "hp_bekas"
  | "motor";

export type Item = { id: ItemId; name: { id: string; en: string }; emoji: string; base: number };

export const ITEMS: Record<ItemId, Item> = {
  kaos: { id: "kaos", name: { id: "Kaos sablon", en: "Printed T-shirt" }, emoji: "👕", base: 40_000 },
  powerbank: { id: "powerbank", name: { id: "Powerbank", en: "Power bank" }, emoji: "🔋", base: 170_000 },
  helm: { id: "helm", name: { id: "Helm", en: "Helmet" }, emoji: "⛑️", base: 260_000 },
  kemeja_batik: { id: "kemeja_batik", name: { id: "Kemeja batik", en: "Batik shirt" }, emoji: "👘", base: 250_000 },
  setelan_linen: { id: "setelan_linen", name: { id: "Setelan linen", en: "Linen set" }, emoji: "👗", base: 250_000 },
  earbuds: { id: "earbuds", name: { id: "Earbuds", en: "Earbuds" }, emoji: "🎧", base: 560_000 },
  gulungan_kain: { id: "gulungan_kain", name: { id: "Gulungan kain", en: "Fabric roll" }, emoji: "🧵", base: 700_000 },
  hp_bekas: { id: "hp_bekas", name: { id: "HP bekas", en: "Used phone" }, emoji: "📱", base: 1_700_000 },
  motor: { id: "motor", name: { id: "Motor matic bekas", en: "Used scooter" }, emoji: "🛵", base: 11_000_000 },
};

export const GOAL_ITEM: ItemId = "motor";

/** What a seller does with items it sells: the share of its own price it pays to buy them back. */
export const BUYBACK_SHARE = 0.85;

type Listing = { item: ItemId; factor: number; perDay: number };

export type Place = {
  id: string;
  kind: "seller" | "buyer";
  name: string;
  location: string;
  /** Portrait id for sellers we already have sprites for; otherwise an emoji. */
  portrait?: string;
  emoji: string;
  /** Sellers: what they sell (factor × base, perDay = stock). Buyers: what they pay for (perDay = demand). */
  listings: Listing[];
};

export const PLACES: Place[] = [
  {
    id: "bu-siti",
    kind: "seller",
    name: "Bu Siti",
    location: "Tanah Abang",
    portrait: "bu-siti",
    emoji: "🧕",
    listings: [
      { item: "kaos", factor: 0.8, perDay: 10 },
      { item: "kemeja_batik", factor: 0.85, perDay: 6 },
      { item: "gulungan_kain", factor: 0.85, perDay: 4 },
    ],
  },
  {
    id: "koh-ahong",
    kind: "seller",
    name: "Koh Ahong",
    location: "Glodok",
    portrait: "koh-ahong",
    emoji: "🧑‍💼",
    listings: [
      { item: "powerbank", factor: 0.85, perDay: 6 },
      { item: "earbuds", factor: 0.85, perDay: 4 },
      { item: "hp_bekas", factor: 0.9, perDay: 2 },
    ],
  },
  {
    id: "bang-jago",
    kind: "seller",
    name: "Bang Jago",
    location: "Lapak Motor",
    portrait: "bang-jago",
    emoji: "🧔",
    listings: [
      { item: "helm", factor: 0.85, perDay: 5 },
      { item: "motor", factor: 0.91, perDay: 1 },
    ],
  },
  {
    id: "kak-rara",
    kind: "seller",
    name: "Kak Rara",
    location: "Online",
    portrait: "kak-rara",
    emoji: "💁‍♀️",
    listings: [
      { item: "setelan_linen", factor: 0.9, perDay: 5 },
      { item: "kaos", factor: 1.0, perDay: 6 },
    ],
  },
  {
    id: "tante-siska",
    kind: "buyer",
    name: "Tante Siska",
    location: "Arisan, Tebet",
    emoji: "👩",
    listings: [
      { item: "kaos", factor: 1.2, perDay: 8 },
      { item: "kemeja_batik", factor: 1.2, perDay: 5 },
      { item: "setelan_linen", factor: 1.2, perDay: 4 },
    ],
  },
  {
    id: "dimas",
    kind: "buyer",
    name: "Dimas",
    location: "Kosan, Depok",
    emoji: "🧑‍🎓",
    listings: [
      { item: "powerbank", factor: 1.15, perDay: 5 },
      { item: "earbuds", factor: 1.15, perDay: 3 },
      { item: "hp_bekas", factor: 1.1, perDay: 2 },
    ],
  },
  {
    id: "haji-romli",
    kind: "buyer",
    name: "Haji Romli",
    location: "Kolektor, Matraman",
    emoji: "👳",
    listings: [{ item: "helm", factor: 1.25, perDay: 4 }],
  },
  {
    id: "ci-novi",
    kind: "buyer",
    name: "Ci Novi",
    location: "Larke Textile, Tanah Abang",
    portrait: "ci-novi",
    emoji: "👩‍💼",
    listings: [{ item: "gulungan_kain", factor: 1.2, perDay: 4 }],
  },
];

export function placeById(id: string): Place | undefined {
  return PLACES.find((p) => p.id === id);
}

// ---------- Days and prices ----------

const WIB_OFFSET_MS = 7 * 3_600_000;
const PASAR_PAGI_HOUR = 5;

/** The market day: it starts at 05:00 WIB. Returned as "YYYY-MM-DD". */
export function marketDay(now: Date): string {
  return new Date(now.getTime() + WIB_OFFSET_MS - PASAR_PAGI_HOUR * 3_600_000).toISOString().slice(0, 10);
}

/** When the next pasar pagi happens (05:00 WIB). */
export function nextPasarPagi(now: Date): Date {
  const day = marketDay(now);
  return new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000 - WIB_OFFSET_MS + PASAR_PAGI_HOUR * 3_600_000);
}

/** Small deterministic hash → [0, 1). Same inputs, same number, on server and browser. */
export function seeded(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Today's drift for one item at one place: −10% … +10%. */
export function drift(day: string, placeId: string, item: ItemId): number {
  return (seeded(`${day}|${placeId}|${item}`) - 0.5) * 0.2;
}

function roundPrice(value: number): number {
  return value >= 1_000_000 ? Math.round(value / 50_000) * 50_000 : Math.round(value / 1_000) * 1_000;
}

/** Price of one unit at a place today: what a seller asks, or what a buyer pays. */
export function unitPrice(day: string, place: Place, item: ItemId): number | null {
  const listing = place.listings.find((l) => l.item === item);
  if (!listing) return null;
  return roundPrice(ITEMS[item].base * listing.factor * (1 + drift(day, place.id, item)));
}

/** The cheapest price any seller asks for an item today. */
export function cheapestSellerPrice(day: string, item: ItemId): number | null {
  const prices = PLACES.filter((p) => p.kind === "seller")
    .map((p) => unitPrice(day, p, item))
    .filter((v): v is number => v !== null);
  return prices.length ? Math.min(...prices) : null;
}

/**
 * What a seller pays to take back an item it sells ("lempar"): 85% of the CHEAPEST seller
 * price for it today, the same at every seller. Pegging it to the cheapest price means you can
 * never buy at one seller and dump at another for a profit; dumping always loses money.
 */
export function buybackPrice(day: string, seller: Place, item: ItemId): number | null {
  if (seller.kind !== "seller" || !seller.listings.some((l) => l.item === item)) return null;
  const cheapest = cheapestSellerPrice(day, item);
  return cheapest === null ? null : Math.floor((cheapest * BUYBACK_SHARE) / 1_000) * 1_000;
}

/**
 * The safe value of an item in your gudang: the best buyback price any seller pays today.
 * Used for net worth, so holding stock never makes you look richer than you are.
 */
export function quickSellValue(day: string, item: ItemId): number {
  const prices = PLACES.filter((p) => p.kind === "seller")
    .map((p) => buybackPrice(day, p, item))
    .filter((v): v is number => v !== null);
  return prices.length ? Math.max(...prices) : 0;
}

// ---------- What a trade means ----------

export type TradeSide = "buy" | "sell";

export type TradeQuote = {
  side: TradeSide;
  place: Place;
  item: ItemId;
  unitPrice: number;
  /** Daily cap at this place for this item (stock or demand), or null for buybacks. */
  dailyLimit: number | null;
};

/**
 * Resolve a requested trade into a price and limit, or null if that place doesn't trade it.
 * `extraUnits` = langganan bonus stock/demand for this player (see relations.ts).
 *  * buy from a seller that lists the item → its price, limited by its daily stock
 *  * sell to a buyer that wants the item → its price, limited by its daily demand
 *  * sell to a seller that sells the item → its buyback price, no limit ("lempar")
 */
export function quote(day: string, placeId: string, item: ItemId, side: TradeSide, extraUnits = 0): TradeQuote | null {
  const place = placeById(placeId);
  if (!place || !(item in ITEMS)) return null;
  const listing = place.listings.find((l) => l.item === item);
  if (!listing) return null;
  if (side === "buy") {
    if (place.kind !== "seller") return null;
    return { side, place, item, unitPrice: unitPrice(day, place, item)!, dailyLimit: listing.perDay + extraUnits };
  }
  if (place.kind === "buyer") return { side, place, item, unitPrice: unitPrice(day, place, item)!, dailyLimit: listing.perDay + extraUnits };
  return { side, place, item, unitPrice: buybackPrice(day, place, item)!, dailyLimit: null };
}

/** Key for counting today's use of a place's stock or demand. */
export function usageKey(placeId: string, item: ItemId, side: TradeSide): string {
  return `${side}:${placeId}:${item}`;
}
