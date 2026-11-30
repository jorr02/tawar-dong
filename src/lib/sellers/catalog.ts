// Public seller info: safe to ship to the browser. No floor prices, no persona prompts.
import type { DealIssue } from "@/lib/engine/types";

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
  /** "buy" = boss level: the AI buys from the player, so the player wants a HIGH price. */
  side?: "sell" | "buy";
  /** Price unit shown after prices (per piece). */
  unit?: { id: string; en: string };
  quantityNote?: { id: string; en: string };
  /** Negotiable terms besides price (multi-issue levels). Player costs are public; her valuations aren't. */
  issues?: DealIssue[];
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
    id: "ci-novi",
    name: "Ci Novi",
    location: "Larke Textile · Tanah Abang",
    locationBanner: "TANAH ABANG — LARKE TEXTILE",
    avatarEmoji: "👩‍💼",
    level: 5,
    difficulty: 5,
    language: "id",
    side: "buy",
    item: { name: "Kancing lapis emas", nameEn: "Gold-plated buttons", emoji: "🟡" },
    unit: { id: "/pcs", en: "/pc" },
    quantityNote: { id: "kancing kuningan lapis emas 18mm buat koleksi baru Larke Textile", en: "18mm gold-plated brass buttons for Larke Textile's new collection" },
    openingPrice: 4_500,
    playerBudget: 5_200,
    stepperStep: 50,
    stepperStartPct: 1.3,
    hasClock: false,
    chatStyle: "dialogue",
    issues: [
      {
        id: "payment",
        kind: "payment",
        label: { id: "Pembayaran", en: "Payment" },
        defaultOption: "cash",
        options: [
          { id: "cash", label: { id: "Cash", en: "Cash" }, yourCost: 0, days: 0 },
          { id: "net30", label: { id: "Tempo 30 hari", en: "30-day terms" }, yourCost: 50, days: 30 },
          { id: "net60", label: { id: "Tempo 60 hari", en: "60-day terms" }, yourCost: 110, days: 60 },
        ],
      },
      {
        id: "delivery",
        kind: "delivery",
        label: { id: "Pengiriman", en: "Delivery" },
        defaultOption: "w6",
        options: [
          { id: "w6", label: { id: "6 minggu", en: "6 weeks" }, yourCost: 0, days: 42 },
          { id: "w4", label: { id: "4 minggu", en: "4 weeks" }, yourCost: 80, days: 28 },
          { id: "w2", label: { id: "2 minggu (lembur)", en: "2 weeks (overtime)" }, yourCost: 220, days: 14 },
        ],
      },
      {
        id: "volume",
        kind: "volume",
        label: { id: "Jumlah", en: "Volume" },
        defaultOption: "k10",
        options: [
          { id: "k5", label: { id: "5.000 pcs", en: "5,000 pcs" }, yourCost: 100 },
          { id: "k10", label: { id: "10.000 pcs", en: "10,000 pcs" }, yourCost: 0 },
          { id: "k20", label: { id: "20.000 pcs", en: "20,000 pcs" }, yourCost: -150 },
        ],
      },
    ],
    teaser: {
      id: "Boss level. Kali ini KAMU yang jualan: kancing emas buat brand baju Ci Novi. Jago hitung, dan katanya ada dua vendor lain yang lebih murah…",
      en: "Boss level. This time YOU sell: gold buttons for Ci Novi's clothing brand. She's sharp with numbers and says two other vendors quoted lower…",
    },
    map: { x: 36, y: 56, icon: "🏭" }, // Tanah Abang, near Bu Siti's stall
    available: true,
  },
];

export function getSellerPublic(id: string): SellerPublic | undefined {
  return SELLERS_PUBLIC.find((s) => s.id === id);
}

/** Previous level's seller, used for unlocks. */
export function previousSeller(level: number): SellerPublic | undefined {
  return SELLERS_PUBLIC.find((s) => s.level === level - 1);
}
