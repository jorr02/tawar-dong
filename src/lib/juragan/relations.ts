// Mode Juragan langganan: how well each character knows you this season.
// Pure, so the server, the browser and the tests agree on levels and perks.
import { formatRupiah } from "@/lib/engine/price-parse";
import { GOAL_ITEM, ITEMS, type ItemId, type TradeSide } from "./market";

export type LevelId = "baru" | "kenal" | "langganan" | "keluarga";

export const LEVELS: { id: LevelId; min: number; emoji: string; name: { id: string; en: string } }[] = [
  { id: "baru", min: 0, emoji: "🆕", name: { id: "Baru", en: "New" } },
  { id: "kenal", min: 10, emoji: "👋", name: { id: "Kenal", en: "Known" } },
  { id: "langganan", min: 30, emoji: "🤝", name: { id: "Langganan", en: "Regular" } },
  { id: "keluarga", min: 60, emoji: "💛", name: { id: "Keluarga", en: "Family" } },
];

/** 0 = Baru … 3 = Keluarga. */
export function levelIndex(points: number): number {
  let i = 0;
  for (let k = 0; k < LEVELS.length; k++) if (points >= LEVELS[k].min) i = k;
  return i;
}

/** Points needed for the next level, or null at the top. */
export function nextLevelAt(points: number): number | null {
  return LEVELS[levelIndex(points) + 1]?.min ?? null;
}

export type Outcome = "deal" | "no_deal" | "walked_away" | "angry";

export type Relation = {
  points: number;
  deals: number;
  haggles: number;
  last: { side: TradeSide; item: ItemId; qty: number; price: number; outcome: Outcome; at: string } | null;
};

export const EMPTY_RELATION: Relation = { points: 0, deals: 0, haggles: 0, last: null };

// ---------- Points ----------

export const POINTS = { quickTrade: 1, haggleDeal: 3, happyBonus: 2, walkedAway: -1, angry: -3, orderDelivered: 3, missedOrder: -3 } as const;

/** How a finished haggle went, from the engine's end state. */
export function haggleOutcome(status: "deal" | "no_deal" | "active", endReason: string | null): Outcome {
  if (status === "deal") return "deal";
  if (endReason === "walked_away") return "walked_away";
  if (endReason === "patience" || endReason === "insulted") return "angry";
  return "no_deal";
}

export function hagglePoints(outcome: Outcome, mood: number): number {
  if (outcome === "deal") return POINTS.haggleDeal + (mood >= 70 ? POINTS.happyBonus : 0);
  if (outcome === "walked_away") return POINTS.walkedAway;
  if (outcome === "angry") return POINTS.angry;
  return POINTS.walkedAway;
}

// ---------- Perks ----------

/** Better opening price in a haggle: 0%, 2%, 4%, 6%. */
export function openingBonus(points: number): number {
  return levelIndex(points) * 0.02;
}

/** Friendlier start: +0, +5, +10, +15 mood. */
export function moodBonus(points: number): number {
  return levelIndex(points) * 5;
}

/** Extra daily stock (sellers) or demand (buyers): +0…+3 units. Never for the goal item. */
export function stockBonus(points: number, item: ItemId): number {
  return item === GOAL_ITEM ? 0 : levelIndex(points);
}

// ---------- Memory ----------

/** A line for the character's prompt: who this player is to them and what happened last time. */
export function memoryNote(rel: Relation): string {
  const level = LEVELS[levelIndex(rel.points)];
  const parts = [
    `Relationship with the player this month: "${level.name.id}" (${level.name.en}).` +
      (rel.deals > 0 ? ` You've done ${rel.deals} deal${rel.deals > 1 ? "s" : ""} together this month.` : " You haven't traded with them before."),
  ];
  const l = rel.last;
  if (l) {
    const what = `${l.qty} × ${ITEMS[l.item]?.name.id ?? l.item}`;
    const youDid = l.side === "buy" ? `they bought ${what} from you` : `they sold you ${what}`;
    if (l.outcome === "deal") parts.push(`Last time ${youDid} at ${formatRupiah(l.price)} each.`);
    if (l.outcome === "walked_away") parts.push("Last time they walked away without a deal.");
    if (l.outcome === "angry") parts.push("Last time the haggle ended badly: they were rude or wore out your patience. You still remember it a little.");
    if (l.outcome === "no_deal") parts.push("Last time you didn't reach a deal.");
  }
  parts.push(
    level.id === "baru"
      ? "Treat them like a new customer."
      : "Show that you recognise them: mention the last deal or your history ONCE, naturally, early in the chat. Be warmer the closer you are.",
  );
  return parts.join(" ");
}

/** What the character says before the usual greeting, by level. */
export function greetingPrefix(points: number, lang: "id" | "en" = "id"): string {
  const lines =
    lang === "en"
      ? ["", "Oh, {honorific} again! ", "Hey, my regular is here! ", "Ah, my favourite {honorific}! "]
      : ["", "Eh, {honorific} lagi! ", "Wah, langganan saya dateng! ", "Nah, ini dia {honorific} kesayangan! "];
  return lines[levelIndex(points)];
}
