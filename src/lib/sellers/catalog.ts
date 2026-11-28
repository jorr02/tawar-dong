// Public seller info: safe to ship to the browser. No floor prices, no persona prompts.

export type SellerPublic = {
  id: string;
  name: string;
  location: string;
  locationBanner: string;
  avatarEmoji: string;
  level: number;
  difficulty: number; // 1–5 stars
  language: "id" | "en";
  item: { name: string; nameEn: string; emoji: string };
  openingPrice: number;
  playerBudget: number;
  startClockMinutes?: number;
  hasClock: boolean;
  teaser: { id: string; en: string };
  available: boolean; // false = coming in a later phase
};

export const SELLERS_PUBLIC: SellerPublic[] = [
  {
    id: "bu-siti",
    name: "Bu Siti",
    location: "Tanah Abang",
    locationBanner: "TANAH ABANG",
    avatarEmoji: "🧕",
    level: 1,
    difficulty: 1,
    language: "id",
    item: { name: "Kemeja batik tulis", nameEn: "Hand-drawn batik shirt", emoji: "👘" },
    openingPrice: 350_000,
    playerBudget: 220_000,
    startClockMinutes: 16 * 60 + 30,
    hasClock: true,
    teaser: {
      id: "Ramah, cerewet, dan selalu ngeluh soal modal. Tapi kok dia lihat jam terus ya?",
      en: "Warm, chatty, always complaining about her costs. Why does she keep checking the time?",
    },
    available: true,
  },
];

export function getSellerPublic(id: string): SellerPublic | undefined {
  return SELLERS_PUBLIC.find((s) => s.id === id);
}
