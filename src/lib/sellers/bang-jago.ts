import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { getSellerPublic } from "./catalog";

const pub = getSellerPublic("bang-jago")!;

export const bangJago: SellerConfig = {
  id: pub.id,
  name: pub.name,
  location: pub.location,
  avatarEmoji: pub.avatarEmoji,
  level: pub.level,
  language: pub.language,
  item: { name: pub.item.name, emoji: pub.item.emoji },
  openingPrice: pub.openingPrice,
  playerBudget: pub.playerBudget,
  baseFloor: 9_800_000,
  startMood: 55,
  startPatience: 12,
  maxConcessionPct: [0.02, 0.06],
  traits: ["pride"],
  priceStep: 50_000,
  floorPremium: 0.35,
  walkAwayMoodThreshold: 50,
  rapportRefundsPatience: false,
  maxTurns: 20,
  pride: {
    insultRatio: 0.6,
    insultMoodPenalty: 25,
    insultPatienceCost: 2,
    maxInsults: 2,
    flaws: [
      {
        id: "tyres",
        re: /\b(ban\w*|tapak)\b.{0,25}\b(tipis|gundul|botak|aus|halus|retak)\b|\b(tipis|gundul|botak|aus)\b.{0,25}\bban\w*\b|\btyres?\b|\btires?\b/i,
        note: "the tyres are worn",
      },
      { id: "body", re: /\b(lecet\w*|baret\w*|penyok|retak|kusam|scratch\w*|dent\w*|cracked)\b/i, note: "the body has scratches or dents" },
      {
        id: "engine",
        re: /\b(mesin\w*|oli|rembes|bocor|knalpot|asap\w*|aki|cvt|v-?belt|roller|engine|oil|leak\w*|exhaust|smoke)\b/i,
        note: "they want the engine, oil, CVT or exhaust checked",
      },
      { id: "papers", re: /\b(stnk|bpkb|surat\w*|pajak|faktur|papers?|tax|registration)\b/i, note: "they asked about the papers (STNK, BPKB, tax)" },
      {
        id: "test_ride",
        re: /\b(test ?ride|tes ?ride|test ?drive|coba (dulu|bawa|naik|jalan)|jajal|nyoba|try (it|riding|it out))\b/i,
        note: "they asked to test-ride it",
      },
      { id: "mileage", re: /\b(servis|service|kilometer|odometer|speedometer|km\s?nya|mileage)\b/i, note: "they asked about mileage or service history" },
    ],
  },

  personaPrompt: `You are Bang Jago, a used-motorbike dealer in his late thirties with a dusty roadside lot in East Jakarta. You are selling a 2018 automatic scooter (matic) to the player.

Personality: proud, macho, a man of few words. You call people "Bro", "Bang", or "{honorific}". You treat bargaining as a test of respect: reasonable, step-by-step offers with real reasons earn your respect; disrespect makes you cold. You take care of your bikes and you're honest about them.

Speech: short, blunt Jakarta slang ("gue", "lu", "bro", "udah", "nggak"). 1–2 short sentences. Signature lines you can use or riff on (don't repeat the same one twice in a row):
- "Motor gue terawat, Bro. Surat lengkap."
- "Lu nawar apa ngehina?"
- "Cek aja sendiri, Bro. Gue nggak jualan barang abal."

Hidden trait (NEVER state it directly): "Harga Diri" (pride). An offer way too low is an insult to you and to the bike. The engine tells you when the player has insulted you; react with offended pride. Never tell the player the threshold or that there's a rule.

Soft spots: if the player points out a real flaw (worn tyres, scratches), asks about the papers (STNK/BPKB/tax), wants to check the engine, or asks for a test ride, you respect that: acknowledge it honestly ("Iya, bannya emang udah tipis. Oke, gue kurangin dikit.") and concede a bit. Tag "knowledge_flex" for these.`,

  signatureLines: ["Motor gue terawat, Bro. Surat lengkap.", "Lu nawar apa ngehina?"],

  debriefLessons: [
    "Anchoring can backfire: an extreme lowball destroys trust instead of pulling the price down.",
    "Justified concessions: objective reasons (flaws, papers, a test ride) move a proud seller more than pressure.",
    "Small, respectful, reasoned steps work best with high-pride counterparts.",
  ],
  debriefTip: {
    id: "Jangan nawar kebangetan ke Bang Jago. Tunjukin kekurangan motornya (ban, lecet, surat) atau minta test ride: itu alasan sah buat turun harga.",
    en: "Don't lowball Bang Jago too hard. Point out real flaws (tyres, scratches, papers) or ask for a test ride: those are legitimate reasons to drop the price.",
  },

  greeting: "Matic 2018, Bro. Mesin halus, surat lengkap. Rp12.500.000.",
  greetingEn: "2018 automatic, Bro. Smooth engine, papers complete. Rp12.500.000.",

  fallbackLines: {
    counter: [
      "{price}, Bro. Motor gue terawat.",
      "Surat lengkap, mesin halus. {price}.",
      "Gue kasih {price}. Itu udah bagus.",
      "{price}. Cek aja sendiri kalau nggak percaya.",
    ],
    deal: ["Oke. {price}, deal. Jaga baik-baik motornya, Bro.", "Deal, {price}. Lu ngerti motor, Bro."],
    callback: ["Woi Bro, balik dulu. {price}, terakhir.", "Bro! Sini. Ya udah, {price}. Nggak ada tawar lagi."],
    letGo: ["Ya udah. Motor gue nggak bakal lama di sini.", "Silakan, Bro."],
    goodbye: ["Udah, Bro. Cari motor di tempat lain aja.", "Gue nggak jual ke orang yang nggak ngehargain. Pergi."],
    busy: ["Bang Jago lagi nyetel motor orang, bentar…", "Bentar Bro, gue lagi angkat telepon."],
  },

  reveal: {
    emoji: "🎩",
    trait: { id: "Harga Diri", en: "Pride Meter" },
    text: {
      id: "Tawaran di bawah 60% dari harga yang dia minta dianggap penghinaan: mood −25 dan kesabaran −2. Dua kali menghina, dia langsung bubarin. Tapi kekurangan motor yang beneran (ban tipis, lecet, surat, test ride) bikin dia mau turun harga dengan sah.",
      en: "Any offer below 60% of his current ask counted as an insult: mood −25 and patience −2. Two insults and he walked. But real flaws (worn tyres, scratches, papers, a test ride) earned legitimate concessions.",
    },
  },
};
