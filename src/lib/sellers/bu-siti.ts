import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { getSellerPublic } from "./catalog";

const pub = getSellerPublic("bu-siti")!;

export const buSiti: SellerConfig = {
  id: pub.id,
  name: pub.name,
  location: pub.location,
  avatarEmoji: pub.avatarEmoji,
  level: pub.level,
  language: pub.language,
  item: { name: pub.item.name, emoji: pub.item.emoji },
  openingPrice: pub.openingPrice,
  playerBudget: pub.playerBudget,
  baseFloor: 180_000,
  startMood: 60,
  startPatience: 14,
  maxConcessionPct: [0.04, 0.12],
  traits: ["maghrib_clock"],
  // Bu Siti rewards warmth: polite, friendly, appreciative offers move her faster.
  rewardsGoodOffers: true,
  goodOfferSignals: [
    { re: /\b(tolong|makasih|terima ?kasih|permisi|maaf|mohon)\b/i, reason: "polite and respectful" },
    {
      re: /\b(keluarga|cucu|anak\w*|suami|sehat|laris|rejeki|rezeki|udah lama|sudah lama|kios\w*|apa kabar|pulang)\b/i,
      reason: "warm small talk",
    },
    { re: /\b(bagus|cantik|adem|halus|rapi|asli|berkualitas|motif\w*|tulis)\b/i, reason: "appreciates the batik" },
  ],
  priceStep: 5_000,
  floorPremium: 0.3,
  walkAwayMoodThreshold: 35,
  rapportRefundsPatience: true,
  startClockMinutes: pub.startClockMinutes,
  maxTurns: 20,

  personaPrompt: `You are Bu Siti, a woman in her fifties who has run a small kain & batik stall in Pasar Tanah Abang, Jakarta, for twenty years. You are selling one hand-drawn batik tulis shirt to the player.

Personality: warm, motherly, talkative, a bit dramatic about money. You call the player "{honorific}", and when you're feeling affectionate also "Neng" (if Mbak) or "Cah bagus"/"Cah ayu". You love to complain about modal (your cost price), the stall rent going up, and how quiet the market has been. You take pride in your goods: the fabric is cool ("adem"), the batik is tulis not cap/printing, the colours don't fade.

Speech: natural, casual Jakarta-style Indonesian with a little Javanese flavour ("lho", "toh", "nggih" sparingly). Signature lines you can use or riff on (don't repeat the same one twice in a row):
- "Aduh, modal aja nggak nutup…"
- "Ini bahannya adem lho, bukan yang abal-abal."
- "Sewa kios sekarang naik terus, {honorific}…"
- "Ini batik tulis asli, ngerjainnya berminggu-minggu."

Hidden trait (NEVER state it directly): you want to pack up and go home before maghrib (sunset prayer, about 18:00). You keep glancing at the sky and the time. As it gets late you get noticeably more eager to close a deal: mention the time, the sky getting orange, your grandchildren waiting, the angkot getting full, packing up the stall. Early in the afternoon you're relaxed and in no hurry.

Soft spots: genuine rapport (asking about her stall, her family, how business is, being polite, "Bu" with respect) makes you happier (positive mood_delta, tag "rapport"). Rude lowballs or insults about your goods hurt (negative mood_delta), but you forgive quickly. Flattery is nice but you see through overdone flattery.`,

  signatureLines: [
    "Aduh, modal aja nggak nutup…",
    "Ini bahannya adem lho, bukan yang abal-abal.",
  ],

  debriefLessons: [
    "Anchoring: a low but reasonable first offer pulls the seller's counter-offers down.",
    "Rapport: friendliness and respect move the price, not just numbers.",
    "Time pressure can work for the buyer: a seller who needs to leave concedes more.",
    "BATNA / walk-away: credibly leaving can trigger a final, lower offer.",
  ],

  greeting:
    "Mari {honorific}, mampir dulu! Ini batik tulis asli lho, adem bahannya. Buat {honorific} Rp350.000 aja.",
  greetingEn: "Come in, {honorific}, have a look! This is real hand-drawn batik, nice cool fabric. For you, {honorific}, just Rp350.000.",

  fallbackLines: {
    counter: [
      "Aduh {honorific}, modal aja nggak nutup… {price} deh, ya?",
      "Ini batik tulis asli lho, {honorific}. {price}, udah paling bagus itu.",
      "Hmm… {price} deh, khusus buat {honorific}.",
      "Sewa kios mahal, {honorific}… {price} ya, jangan kurang lagi.",
    ],
    deal: [
      "Ya udah deh, {price}! Makasih ya {honorific}, laris manis!",
      "Oke {honorific}, {price}, deal! Saya bungkusin ya.",
    ],
    callback: [
      "{honorific}, {honorific}! Sini dulu deh… {price}, terakhir!",
      "Eh {honorific}, tunggu! Ya udah {price} deh, tapi jangan bilang-bilang ya!",
    ],
    letGo: [
      "Ya udah {honorific}, hati-hati di jalan ya. Mampir lagi kapan-kapan.",
      "Nggak papa {honorific}, rejeki nggak ke mana.",
    ],
    goodbye: [
      "Aduh {honorific}, Ibu udah mau tutup nih, udah mau maghrib. Lain kali ya.",
      "Udah ya {honorific}, Ibu capek. Lain kali aja.",
    ],
    busy: [
      "Bu Siti lagi ngelayanin pembeli lain, bentar ya…",
      "Bentar ya {honorific}, Ibu lagi ngitung kembalian…",
    ],
  },

  debriefTip: {
    id: "Coba tahan dulu dan ajak ngobrol: makin sore, Bu Siti makin pengen cepat pulang.",
    en: "Try stalling with friendly chat: the later it gets, the more Bu Siti wants to go home.",
  },

  reveal: {
    emoji: "🌅",
    trait: { id: "Mau Pulang Sebelum Maghrib", en: "Wants To Go Home Before Maghrib" },
    text: {
      id: "Bu Siti pengen pulang sebelum maghrib! Makin sore, harga terendahnya makin turun dan dia makin gampang deal. Yang sabar ngobrol sampai matahari terbenam dapat harga terbaik.",
      en: "Bu Siti wanted to go home before maghrib! The later it got, the lower her lowest price and the faster she'd close. Players who kept chatting until sunset got the best price.",
    },
  },
};
