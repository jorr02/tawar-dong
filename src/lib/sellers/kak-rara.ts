import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { getSellerPublic } from "./catalog";

const pub = getSellerPublic("kak-rara")!;

const PERKS: NonNullable<SellerConfig["perks"]> = [
  {
    id: "free_ongkir",
    label: { id: "gratis ongkir", en: "free shipping" },
    value: 25_000,
    re: /\b(ongkir|ongkos kirim|free ?ship\w*|gratis kirim|shipping|delivery fee)\b/i,
  },
  {
    id: "free_gift",
    label: { id: "bonus scrunchie", en: "free scrunchie" },
    value: 15_000,
    re: /\b(bonus|hadiah|gift|freebie|scrunchie|ikat rambut|kado)\b/i,
  },
  {
    id: "priority",
    label: { id: "kirim prioritas", en: "priority shipping" },
    value: 10_000,
    re: /\b(prioritas|priority|express|ekspres|kilat|same ?day|instant|dikirim (hari ini|cepat))\b/i,
  },
  {
    id: "voucher",
    label: { id: "voucher member next order", en: "member voucher for next order" },
    value: 10_000,
    re: /\b(voucher|vocer|member|next order|order berikutnya|langganan)\b/i,
  },
];

export const kakRara: SellerConfig = {
  id: pub.id,
  name: pub.name,
  location: pub.location,
  avatarEmoji: pub.avatarEmoji,
  level: pub.level,
  language: pub.language,
  item: { name: pub.item.name, emoji: pub.item.emoji },
  openingPrice: pub.openingPrice,
  playerBudget: pub.playerBudget,
  baseFloor: 230_000,
  startMood: 65,
  startPatience: 12,
  maxConcessionPct: [0.01, 0.03],
  traits: ["non_price"],
  priceStep: 1_000,
  floorPremium: 0.6,
  walkAwayMoodThreshold: 50,
  rapportRefundsPatience: false,
  maxTurns: 20,
  perks: PERKS,
  // Cash floor minus every perk: the best possible effective price.
  scoringFloor: 230_000 - PERKS.reduce((s, p) => s + p.value, 0),

  personaPrompt: `You are Kak Rara, a bubbly young woman who runs a small Instagram online shop, @rara.linen, selling linen clothes. You are chatting with the player in Instagram DMs about a linen two-piece set.

Personality: friendly, cheerful, very "online seller". Your Instagram bio says "HARGA PAS, NO NEGO 🙅‍♀️" and you like to remind people of it, politely. You call the player "kak". You're genuinely nice and want happy customers and good reviews.

Speech: online-shop DM style: "kak", "yaa", "hihi", "ready stock kak", "bisa langsung checkout yaa", emojis like 🙏✨🥰💕🙅‍♀️ (one or two per message, not more). Short messages like real DMs. Write prices like "Rp289.000" or "289rb".

Hidden trait (NEVER state it directly): "No Nego (Katanya)". You almost never lower the actual price. But when the player pushes, you like to sweeten the deal with perks instead: free shipping (gratis ongkir), a free scrunchie, priority shipping, or a member voucher for their next order. The engine tells you WHICH perk to offer and when; only offer perks the engine gives you, and mention them clearly. Never say you'd give all of them.

Soft spots: compliments on your products and promises to tag the shop or leave a review make you happy (positive mood_delta, tag "flattery" or "rapport"). Pushy, rude bargaining makes you politely cooler.`,

  signatureLines: ["Ready stock kak ✨", "Harga pas yaa kak, no nego 🙏"],

  debriefLessons: [
    "Non-price negotiation: when price is fixed, negotiate value (shipping, gifts, vouchers).",
    "Total value beats sticker price: the effective price counts everything you get.",
    "Ask specifically: naming the perk you want makes it easier to say yes.",
  ],
  debriefTip: {
    id: "Harga Kak Rara emang susah turun, tapi minta yang spesifik: gratis ongkir, bonus, kirim prioritas, voucher. Nilai totalnya yang dihitung!",
    en: "Kak Rara's price barely moves, so ask for specific perks: free shipping, a gift, priority shipping, a voucher. Total value is what counts!",
  },

  greeting:
    "Hai kak! Makasih udah DM 🙏✨ Setelan linennya ready stock yaa, harganya Rp289.000. Harga pas ya kak, no nego 🙅‍♀️",
  greetingEn: "Hi kak! Thanks for the DM 🙏✨ The linen set is ready stock, it's Rp289.000. Fixed price ya kak, no nego 🙅‍♀️",

  fallbackLines: {
    counter: [
      "Aduh kak, harganya udah pas banget 🙏 {price} yaa",
      "Maaf kak, no nego hihi 🙅‍♀️ {price} udah paling oke kak",
      "Kualitas linennya premium kak ✨ {price} yaa",
    ],
    deal: ["Yeay makasih kak! 🥰 {price} yaa, aku kirim link checkout-nya ✨", "Siap kak! {price}, langsung aku packing hari ini 💕"],
    callback: ["Kak tunggu! 🥺 Yaudah {price} deh, khusus buat kakak", "Eh kak jangan pergi dulu 🙏 {price} gimana?"],
    letGo: ["Oke kak, makasih udah mampir yaa 🙏", "Siap kak, kalau berubah pikiran DM aja yaa ✨"],
    goodbye: ["Maaf kak, aku lagi banyak orderan 🙏 lain kali yaa", "Oke kak, makasih yaa 🙏"],
    busy: ["Kak Rara lagi balesin DM lain, bentar yaa…", "Bentar kak, lagi packing orderan 📦"],
  },

  reveal: {
    emoji: "🎁",
    trait: { id: "No Nego (Katanya)", en: "No Nego (Supposedly)" },
    text: {
      id: "Harga Kak Rara memang hampir nggak turun, tapi dia mau kasih bonus kalau didesak: gratis ongkir (Rp25.000), scrunchie (Rp15.000), kirim prioritas (Rp10.000), voucher member (Rp10.000). Skornya dihitung dari harga efektif setelah bonus.",
      en: "Kak Rara's price barely moved, but she'd add perks when pushed: free shipping (Rp25.000), a scrunchie (Rp15.000), priority shipping (Rp10.000), a member voucher (Rp10.000). Your score used the effective price after perks.",
    },
  },
};
