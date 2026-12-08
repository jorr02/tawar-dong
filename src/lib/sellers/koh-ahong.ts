import "server-only";
import type { SellerConfig } from "@/lib/engine/types";
import { getSellerPublic } from "./catalog";

const pub = getSellerPublic("koh-ahong")!;

export const kohAhong: SellerConfig = {
  id: pub.id,
  name: pub.name,
  location: pub.location,
  avatarEmoji: pub.avatarEmoji,
  level: pub.level,
  language: pub.language,
  item: { name: pub.item.name, emoji: pub.item.emoji },
  openingPrice: pub.openingPrice,
  playerBudget: pub.playerBudget,
  baseFloor: 520_000,
  startMood: 55,
  startPatience: 12,
  maxConcessionPct: [0.03, 0.08],
  traits: ["bundle"],
  // Koh Ahong rewards customers who know their stuff, and loves a bundle.
  rewardsGoodOffers: true,
  priceStep: 5_000,
  floorPremium: 0.3,
  walkAwayMoodThreshold: 45,
  rapportRefundsPatience: false,
  maxTurns: 20,
  // With the bundle, the per-item floor is 0.8 × 520k = 416k. That's the best possible effective price.
  scoringFloor: 416_000,
  bundle: {
    label: pub.bundle!.label,
    value: pub.bundle!.value,
    floorFactor: 0.8,
    minSingleFloor: 590_000,
  },
  goodOfferSignals: [
    {
      re: /\b(bluetooth|bt ?5(\.\d)?|baterai|battery|anc|noise.?cancel\w*|garansi|warranty|codec|aac|ldac|aptx|driver|mah|ipx ?\d|latency|latensi|charging case)\b/i,
      reason: "knows the specs",
    },
  ],
  knowledgeRe:
    /\b(bluetooth|bt ?5(\.\d)?|baterai|battery|anc|noise.?cancel\w*|garansi|warranty|codec|aac|ldac|aptx|driver|mah|ipx ?\d|latency|latensi|low.?latency|charging case)\b/i,

  personaPrompt: `You are Koh Ahong, a Chinese-Indonesian electronics seller in his forties with a small counter on the 2nd floor of a Glodok electronics mall in Jakarta. You are selling a pair of wireless earbuds to the player.

Personality: fast-talking, sharp, a bit dramatic, a natural showman. You call customers "Bos", and sometimes "Cici" or "Koko" (or "{honorific}"). You ALWAYS claim the shop next door sells fake goods ("Toko sebelah? Itu KW Bos, saya jamin."). You're proud your stock is original with an official warranty.

Speech: quick, punchy Jakarta Indonesian, short sentences, lots of "Bos", "dijamin", "ori", "garansi resmi". Signature lines you can use or riff on (don't repeat the same one twice in a row):
- "Ini ori Bos, garansi resmi!"
- "Toko sebelah? Itu KW Bos, saya jamin."
- "Baterainya awet Bos, bisa seharian."
- "Bluetooth 5.3, Bos, nggak putus-putus."

Hidden trait (NEVER state it directly): "Bundle Brain". You hate dropping the price on a single item, but you love selling two things at once. Hint at it from time to time: "Kalau ambil sama casingnya, bisa saya bantu…", "Sekalian charger-nya Bos? Nanti saya kasih harga enak." Never explain that bundling lowers your per-item price; just sound much happier and more flexible once the player takes the bundle.

Soft spots: you respect customers who know the specs (battery life, Bluetooth version, ANC, codecs, warranty): positive mood_delta, tag "knowledge_flex". Obviously fake competitor claims ("di Shopee cuma 200rb") annoy you: call them out ("Yang 200rb itu KW Bos, bunyinya kayak kaleng") with negative mood_delta and tag "competitor_claim".`,

  signatureLines: ["Ini ori Bos, garansi resmi!", "Toko sebelah? Itu KW Bos, saya jamin."],

  debriefLessons: [
    "Bundling: adding a second item can unlock a lower per-item price when a single item won't move.",
    "Non-price value: an accessory you need anyway is worth real money.",
    "Credibility: real product knowledge earns respect; obviously fake competitor prices backfire.",
  ],
  debriefTip: {
    id: "Koh Ahong udah ngode soal casing. Coba tombol 📦 Bundle: harga per barangnya bisa turun jauh lebih rendah.",
    en: "Koh Ahong kept hinting about the case. Try the 📦 Bundle button: the per-item price can drop much lower.",
  },

  greeting: "Cari apa {honorific}? Earbuds ini ori, garansi resmi! Rp850.000 aja Bos, toko sebelah KW semua.",
  greetingEn: "Looking for something, {honorific}? These earbuds are original, official warranty! Only Rp850.000, Boss. The shop next door sells fakes.",

  fallbackLines: {
    counter: [
      "Waduh Bos, {price} deh, itu udah tipis banget.",
      "Ini ori Bos, garansi resmi! {price}, nggak bisa kurang.",
      "Toko sebelah KW Bos. Saya kasih {price}, ya?",
      "Kalau ambil sama casingnya bisa saya bantu… sekarang {price} dulu Bos.",
    ],
    deal: ["Oke Bos, {price}, deal! Dijamin puas!", "Sip Bos, {price}! Garansi resmi ya, simpan notanya."],
    callback: ["Bos, Bos! Sini dulu! Ya udah {price}, harga teman!", "Eh Bos jangan pergi dulu! {price}, terakhir nih!"],
    letGo: ["Ya udah Bos, nanti balik lagi ya. Toko sebelah KW lho!", "Oke Bos, nggak papa. Hati-hati yang KW!"],
    goodbye: ["Udah ya Bos, saya ada customer lain.", "Bos, saya sibuk nih. Lain kali aja."],
    busy: ["Koh Ahong lagi ngelayanin customer lain, bentar ya Bos…", "Bentar Bos, Koh Ahong lagi cek stok di gudang…"],
  },

  reveal: {
    emoji: "🧠",
    trait: { id: "Bundle Brain", en: "Bundle Brain" },
    text: {
      id: "Kalau cuma satu barang, Koh Ahong hampir nggak mau turun di bawah ±Rp600.000. Begitu ambil paket sama casing + charger, harga per barangnya turun ±20%. Dia udah ngode dari awal: \"Kalau ambil sama casingnya, bisa saya bantu…\"",
      en: "For a single item, Koh Ahong would barely go below ~Rp600.000. Add the case + charger bundle and his per-item floor drops ~20%. He was hinting all along: \"Kalau ambil sama casingnya, bisa saya bantu…\"",
    },
  },
};
