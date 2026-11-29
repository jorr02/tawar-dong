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
  /** Step for the offer stepper buttons. */
  stepperStep: number;
  /** Where the offer stepper starts, as a share of the opening price. */
  stepperStartPct: number;
  startClockMinutes?: number;
  hasClock: boolean;
  /** Shows the 📦 Bundle button. */
  bundle?: { label: { id: string; en: string }; value: number };
  chatStyle: "dialogue" | "dm";
  teaser: { id: string; en: string };
  /** Position on the city map (0–100 %). */
  map: { x: number; y: number; icon: string };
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
    stepperStep: 5_000,
    stepperStartPct: 0.45,
    startClockMinutes: 16 * 60 + 30,
    hasClock: true,
    chatStyle: "dialogue",
    teaser: {
      id: "Ramah, cerewet, dan selalu ngeluh soal modal. Tapi kok dia lihat jam terus ya?",
      en: "Warm, chatty, always complaining about her costs. Why does she keep checking the time?",
    },
    map: { x: 30, y: 38, icon: "🧵" },
    available: true,
  },
  {
    id: "koh-ahong",
    name: "Koh Ahong",
    location: "Glodok",
    locationBanner: "GLODOK — LT. 2",
    avatarEmoji: "🧑‍💼",
    level: 2,
    difficulty: 2,
    language: "id",
    item: { name: "Earbuds wireless", nameEn: "Wireless earbuds", emoji: "🎧" },
    openingPrice: 850_000,
    playerBudget: 600_000,
    stepperStep: 10_000,
    stepperStartPct: 0.6,
    hasClock: false,
    bundle: { label: { id: "casing + charger", en: "case + charger" }, value: 100_000 },
    chatStyle: "dialogue",
    teaser: {
      id: "Ngomongnya cepet, semua barang \"ori Bos!\". Satu barang susah turun… kalau dua?",
      en: "Talks fast, everything is \"ori Bos!\". One item barely moves… but two?",
    },
    map: { x: 66, y: 24, icon: "📟" },
    available: true,
  },
  {
    id: "bang-jago",
    name: "Bang Jago",
    location: "Lapak Motor Bekas",
    locationBanner: "LAPAK MOTOR BEKAS",
    avatarEmoji: "🧔",
    level: 3,
    difficulty: 4,
    language: "id",
    item: { name: "Motor matic 2018", nameEn: "2018 automatic scooter", emoji: "🛵" },
    openingPrice: 12_500_000,
    playerBudget: 10_500_000,
    stepperStep: 100_000,
    stepperStartPct: 0.7,
    hasClock: false,
    chatStyle: "dialogue",
    teaser: {
      id: "Irit kata, gengsinya tinggi. Nawar kebangetan? Siap-siap diusir.",
      en: "Few words, lots of pride. Lowball him too hard and you're out.",
    },
    map: { x: 18, y: 72, icon: "🏍️" },
    available: true,
  },
  {
    id: "kak-rara",
    name: "Kak Rara",
    location: "@rara.linen · Instagram",
    locationBanner: "DM INSTAGRAM",
    avatarEmoji: "💁‍♀️",
    level: 4,
    difficulty: 3,
    language: "id",
    item: { name: "Setelan linen", nameEn: "Linen two-piece set", emoji: "👗" },
    openingPrice: 289_000,
    playerBudget: 240_000,
    stepperStep: 1_000,
    stepperStartPct: 0.8,
    hasClock: false,
    chatStyle: "dm",
    teaser: {
      id: "Bio-nya: \"HARGA PAS, NO NEGO 🙅‍♀️\". Masa sih?",
      en: "Her bio: \"HARGA PAS, NO NEGO 🙅‍♀️\" (fixed price). Really?",
    },
    map: { x: 52, y: 62, icon: "📱" },
    available: true,
  },
  {
    id: "ms-clara",
    name: "Ms. Clara Wijaya",
    location: "PT Nusantara Retail · SCBD",
    locationBanner: "SCBD — 32ND FLOOR",
    avatarEmoji: "👩‍💼",
    level: 5,
    difficulty: 5,
    language: "en",
    item: { name: "500 tote bag (kamu yang jual)", nameEn: "500 tote bags (you're selling)", emoji: "👜" },
    openingPrice: 45_000,
    playerBudget: 52_000,
    stepperStep: 1_000,
    stepperStartPct: 1.2,
    hasClock: false,
    chatStyle: "dialogue",
    teaser: {
      id: "Boss level. Procurement manager, jago data, dan katanya ada dua vendor lain yang lebih murah…",
      en: "Boss level. A data-driven procurement manager who says two other vendors quoted lower…",
    },
    map: { x: 82, y: 50, icon: "🏢" },
    available: false,
  },
];

export function getSellerPublic(id: string): SellerPublic | undefined {
  return SELLERS_PUBLIC.find((s) => s.id === id);
}

/** Previous level's seller, used for unlocks. */
export function previousSeller(level: number): SellerPublic | undefined {
  return SELLERS_PUBLIC.find((s) => s.level === level - 1);
}
