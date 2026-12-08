import "server-only";
import { formatRupiah } from "@/lib/engine/price-parse";
import type { SellerConfig, SellerFallbackLines } from "@/lib/engine/types";
import { ITEMS, buybackPrice, placeById, quote, type ItemId, type TradeSide } from "./market";
import { greetingPrefix, moodBonus, openingBonus } from "./relations";

// Mode Juragan haggling ("Tawar"): the same engine as story mode, with a character config built
// from TODAY'S market price. The code still owns the money:
//  * buying from a seller: opens at the posted price; the secret floor is a share of it, but
//    never at or under what sellers pay back ("lempar"), so haggle-buy-then-dump can't print money.
//  * selling to a buyer: opens AT the posted price (the quick-sell price), so haggling can only
//    add to it; the secret ceiling sits 15–22% above it.
// Kak Rara and Bang Jago stay stubborn (small range, no bonus for good offers).

export type HaggleTicket = {
  userId: string;
  season: string;
  /** Idempotency key of the haggle (energy was paid with it; the deal settles with it). */
  key: string;
  place: string;
  item: ItemId;
  side: TradeSide;
  qty: number;
  day: string;
  /** Buying: the player's cash when the haggle started, to refuse offers they can't pay. */
  cash: number;
  /** Langganan points with this character when the haggle started, and what they remember. */
  points?: number;
  memory?: string;
};

type Persona = {
  /** Buying from a seller: secret floor as a share of the posted price. */
  floorShare?: number;
  /** Selling to a buyer: opening bid (1 = the posted price) and secret ceiling, as shares of it. */
  bidShare?: number;
  ceilingShare?: number;
  startMood: number;
  patience: number;
  concession: [number, number];
  rewardsGoodOffers: boolean;
  walkAwayMoodThreshold: number;
  prompt: string;
  greeting: string;
  greetingEn: string;
  fallback: SellerFallbackLines;
};

const SELLER_FALLBACK: SellerFallbackLines = {
  counter: ["{price} deh, {honorific}. Udah mepet itu.", "Hmm… {price} ya, {honorific}?", "Modal aja udah segitu, {honorific}. {price}."],
  deal: ["Oke {honorific}, {price}, deal!", "Sip, {price}! Makasih ya {honorific}."],
  callback: ["{honorific}! Sini dulu… ya udah {price}, terakhir!", "Eh {honorific}, jangan pergi dulu! {price} deh."],
  letGo: ["Ya udah {honorific}, lain kali mampir lagi ya.", "Oke {honorific}, nggak papa."],
  goodbye: ["Udah ya {honorific}, saya ada pembeli lain.", "Segitu aja ya {honorific}, saya lagi sibuk."],
  busy: ["Bentar ya {honorific}, lagi ngelayanin yang lain…", "Tunggu sebentar {honorific}, lagi cek stok…"],
};

const BUYER_FALLBACK: SellerFallbackLines = {
  counter: ["{price} ya, {honorific}. Segitu dulu.", "Hmm… saya bisa {price}, {honorific}.", "{price} deh, {honorific}, jangan mahal-mahal."],
  deal: ["Oke {honorific}, {price}, saya ambil!", "Deal, {price}! Makasih ya {honorific}."],
  callback: ["{honorific}, tunggu! Ya udah {price}, terakhir ya.", "Eh {honorific}! {price} deh, jangan dijual ke orang lain."],
  letGo: ["Ya udah {honorific}, nggak jadi deh.", "Oke {honorific}, lain kali aja."],
  goodbye: ["Udah ya {honorific}, saya cari di tempat lain aja.", "Segitu aja ya {honorific}."],
  busy: ["Bentar ya {honorific}, lagi ada urusan…", "Tunggu sebentar {honorific}…"],
};

const PERSONAS: Record<string, Persona> = {
  "bu-siti": {
    floorShare: 0.8,
    startMood: 60,
    patience: 10,
    concession: [0.04, 0.1],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 35,
    prompt: `You are Bu Siti, a warm, motherly, talkative woman in her fifties who has run a kain & batik stall in Pasar Tanah Abang for twenty years. Now you sell stock wholesale to small traders like the player (a "juragan" building a trading business). You call the player "{honorific}". You complain a little about modal and stall rent, take pride in your goods, and soften quickly for polite, friendly people who ask about your stall or family. Natural casual Jakarta Indonesian with a little Javanese flavour ("lho", "toh").`,
    greeting: "Mari {honorific}, mau ambil {item}? Barangnya bagus-bagus lho. {price} sebiji ya.",
    greetingEn: "Want some {item}, {honorific}? Lovely quality. {price} each.",
    fallback: SELLER_FALLBACK,
  },
  "koh-ahong": {
    floorShare: 0.82,
    startMood: 55,
    patience: 10,
    concession: [0.04, 0.09],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 40,
    prompt: `You are Koh Ahong, a fast-talking Chinese-Indonesian electronics seller in Glodok. You call the player "Bos" or "{honorific}". You brag that your stock is original with official warranty ("ori, garansi resmi!") and that the shop next door sells fakes. You respect customers who know the specs and who buy in bulk or promise to come back (langganan). Quick, salesy Jakarta Indonesian.`,
    greeting: "Bos! {item} ori, garansi resmi! Buat Bos {price} satunya.",
    greetingEn: "Boss! Original {item}, official warranty! For you, Boss, {price} each.",
    fallback: {
      ...SELLER_FALLBACK,
      counter: ["Waduh Bos, {price} deh, tipis banget itu.", "Ini ori Bos! {price}, nggak bisa kurang.", "Toko sebelah KW Bos. {price} ya?"],
    },
  },
  "bang-jago": {
    floorShare: 0.9,
    startMood: 45,
    patience: 8,
    concession: [0.02, 0.05],
    rewardsGoodOffers: false,
    walkAwayMoodThreshold: 55,
    prompt: `You are Bang Jago, a proud, macho used-motorbike and helmet dealer with a lapak motor in East Jakarta. You call the player "{honorific}" or "Bro". You are stubborn: you hate lowballs, defend your price, and only budge a little when the player is respectful and serious. Short, blunt, streetwise Jakarta Indonesian ("gue", "lo" is fine, "Bro").`,
    greeting: "{item}? Ada, Bro. Kondisi mulus. {price}, nggak pake lama.",
    greetingEn: "Yeah, got {item}, Bro. Mint condition. {price}, no messing around.",
    fallback: {
      ...SELLER_FALLBACK,
      counter: ["{price}, Bro. Barang bagus nggak murah.", "Nggak bisa segitu. {price}, final-ish.", "Gue kasih {price}, udah paling mentok."],
    },
  },
  "kak-rara": {
    floorShare: 0.93,
    startMood: 50,
    patience: 8,
    concession: [0.02, 0.04],
    rewardsGoodOffers: false,
    walkAwayMoodThreshold: 60,
    prompt: `You are Kak Rara, a trendy online shop owner who sells via Instagram DM ("rara.linen"). Your bio says "HARGA PAS, NO NEGO 🙅‍♀️". You call the player "{honorific}" or "Kak". You are polite but very stubborn on price: you prefer to offer small things than cut the price, and only move a tiny bit. Casual DM-style Indonesian with "kak", "yaa", "hehe".`,
    greeting: "Halo kak! {item} ready yaa ✨ {price}/pcs, harga pas hehe",
    greetingEn: "Hi kak! {item} ready ✨ {price}/pc, fixed price hehe",
    fallback: {
      ...SELLER_FALLBACK,
      counter: ["Maaf kak, {price} yaa, udah harga pas hehe", "{price} kak, beneran mentok 🙏", "Kak, paling bisa {price} yaa"],
    },
  },
  "tante-siska": {
    bidShare: 1,
    ceilingShare: 1.2,
    startMood: 60,
    patience: 10,
    concession: [0.03, 0.08],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 35,
    prompt: `You are Tante Siska, a chatty, fashionable auntie in Tebet who organises an arisan and buys clothes from traders to resell to her arisan friends. You are BUYING from the player, so you want a LOW price. You call the player "{honorific}" or "Say". You love compliments, gossip and good stories about the clothes, and pay more for things your friends will love. Chatty Jakarta Indonesian ("ih", "dong", "say").`,
    greeting: "Ih {honorific}, bawa {item} ya? Tante ambil deh, {price} satunya ya, Say.",
    greetingEn: "Ooh {honorific}, you brought {item}? Tante will take them, {price} each, dear.",
    fallback: BUYER_FALLBACK,
  },
  dimas: {
    bidShare: 1,
    ceilingShare: 1.15,
    startMood: 55,
    patience: 9,
    concession: [0.03, 0.07],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 40,
    prompt: `You are Dimas, a university student in a Depok kos who resells gadgets to his friends and campus group chats. You are BUYING from the player, so you want a LOW price. You call the player "{honorific}" or "Bang/Kak". You are budget-minded, compare prices on marketplaces, and pay a bit more when the player knows the specs, offers a warranty, or treats you like a regular. Casual Gen-Z Jakarta Indonesian ("anjir", "wkwk", "bang").`,
    greeting: "Bang, {item} masih ada? Gue bisa {price} per biji, gimana?",
    greetingEn: "Bro, still got {item}? I can do {price} a piece, how about it?",
    fallback: BUYER_FALLBACK,
  },
  "haji-romli": {
    bidShare: 1,
    ceilingShare: 1.22,
    startMood: 55,
    patience: 10,
    concession: [0.03, 0.07],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 40,
    prompt: `You are Haji Romli, a calm, devout older collector in Matraman who buys helmets for his workshop and his ojek driver friends. You are BUYING from the player, so you want a LOW price. You call the player "{honorific}" or "Nak". You are patient and fair, value honesty, politeness and good condition, and dislike pushy sellers. Polite, unhurried Indonesian with a few Betawi touches ("Nak", "insya Allah").`,
    greeting: "Assalamualaikum {honorific}. Bawa {item}? Bapak ambil {price} satunya, ya Nak.",
    greetingEn: "Assalamualaikum {honorific}. Brought {item}? I'll take them at {price} each, Nak.",
    fallback: BUYER_FALLBACK,
  },
  "ci-novi": {
    bidShare: 1,
    ceilingShare: 1.2,
    startMood: 50,
    patience: 9,
    concession: [0.03, 0.07],
    rewardsGoodOffers: true,
    walkAwayMoodThreshold: 45,
    prompt: `You are Ci Novi, a polished, data-driven Chinese-Indonesian businesswoman who owns "Larke Textile" in Tanah Abang with its own sewing workshop. You are BUYING from the player, so you want a LOW price per unit. You call the player "{honorific}". You think in unit costs, margins and lead times, and you respect suppliers who come prepared with numbers, steady supply and good quality. Jakarta business Indonesian mixed with English business words ("Let's be realistic soal angka ya", "margin", "supply").`,
    greeting: "Halo {honorific}. Saya butuh {item}. Saya bisa {price} per unit. Let's be realistic soal angka ya.",
    greetingEn: "Hello {honorific}. I need {item}. I can do {price} per unit. Let's be realistic about the numbers.",
    fallback: BUYER_FALLBACK,
  },
};

export function priceStepFor(price: number): number {
  if (price >= 5_000_000) return 50_000;
  if (price >= 1_000_000) return 10_000;
  if (price >= 100_000) return 5_000;
  return 1_000;
}

const roundUp = (v: number, step: number) => Math.ceil(v / step) * step;
const roundDown = (v: number, step: number) => Math.floor(v / step) * step;

/** Prices for a haggle (all per unit): what the character opens with and its secret limit. */
export function hagglePrices(
  day: string,
  placeId: string,
  item: ItemId,
  side: TradeSide,
  points = 0,
): { market: number; opening: number; limit: number; step: number } | null {
  // Langganan: regulars get a better opening price (never past the secret limit).
  const bonus = openingBonus(points);
  const persona = PERSONAS[placeId];
  const place = placeById(placeId);
  const q = quote(day, placeId, item, side);
  if (!persona || !place || !q) return null;
  const market = q.unitPrice;
  const step = priceStepFor(market);
  if (side === "buy") {
    if (place.kind !== "seller" || !persona.floorShare) return null;
    // Never at or below the buyback price, so a haggled buy can't be dumped for a profit.
    const buyback = buybackPrice(day, place, item) ?? 0;
    const limit = Math.max(roundUp(market * persona.floorShare, step), roundUp(buyback * 1.04 + 1, step));
    const capped = Math.min(limit, market);
    const opening = bonus > 0 ? Math.max(capped, roundDown(market * (1 - bonus), step)) : market;
    return { market, opening, limit: capped, step };
  }
  if (place.kind !== "buyer" || !persona.bidShare || !persona.ceilingShare) return null;
  // Never round the opening under the posted price: haggling must never start worse than a quick sell.
  const limit = Math.max(market, roundDown(market * persona.ceilingShare, step));
  const base = persona.bidShare >= 1 ? market : roundDown(market * persona.bidShare, step);
  const opening = bonus > 0 ? Math.min(limit, Math.max(base, roundUp(base * (1 + bonus), step))) : base;
  return { market, opening, limit, step };
}

/** Can this place be haggled with for this item and side? */
export function canHaggle(placeId: string, item: ItemId, side: TradeSide): boolean {
  const place = placeById(placeId);
  if (!place || !PERSONAS[place.id]) return false;
  return (side === "buy" ? place.kind === "seller" : place.kind === "buyer") && place.listings.some((l) => l.item === item);
}

const GOOD_SIGNALS = [
  { re: /\b(tolong|makasih|terima ?kasih|permisi|maaf|mohon|please|thanks?)\b/i, reason: "polite and respectful" },
  { re: /\b(langganan|sering|rutin|repeat|tiap (minggu|hari|bulan)|borong|ambil banyak|grosir|kerja ?sama)\b/i, reason: "promises repeat business" },
  { re: /\b(apa kabar|sehat|laris|rejeki|rezeki|keluarga|anak\w*|ramai|rame)\b/i, reason: "warm small talk" },
];

/** The engine config for one haggle. Server-only: it holds the secret limit. */
export function haggleConfig(t: Pick<HaggleTicket, "place" | "item" | "side" | "qty" | "day" | "points" | "memory">): SellerConfig | null {
  const persona = PERSONAS[t.place];
  const place = placeById(t.place);
  const points = t.points ?? 0;
  const prices = canHaggle(t.place, t.item, t.side) ? hagglePrices(t.day, t.place, t.item, t.side, points) : null;
  if (!persona || !place || !prices) return null;
  const item = ITEMS[t.item];
  const buying = t.side === "sell"; // the PLAYER sells, so the character buys
  const what = t.qty > 1 ? `${t.qty} × ${item.name.id} (${item.name.en}). ALL PRICES ARE PER UNIT (per pcs)` : `one ${item.name.id} (${item.name.en})`;
  const scene = `\n\nIn this haggle the player wants to ${buying ? "sell you" : "buy"} ${what}.
The quantity is FIXED at ${t.qty} for this haggle; only the price is negotiable. If the player asks for a different quantity ("ambil 2", "borong 10"), don't agree to it: say kindly that this deal is for ${t.qty} pcs and they can come back for more after. You may still let bulk talk soften you a little.`;
  const fill = (line: string, name: string) => line.replace("{item}", name.toLowerCase()).replace("{price}", formatRupiah(prices.opening));
  const greeting = greetingPrefix(points) + fill(persona.greeting, item.name.id);
  const greetingEn = greetingPrefix(points, "en") + fill(persona.greetingEn, item.name.en);
  return {
    side: buying ? "buy" : "sell",
    id: place.portrait ?? place.id,
    name: place.name,
    location: place.location,
    avatarEmoji: place.emoji,
    level: 0,
    language: "id",
    item: { name: item.name.id, emoji: item.emoji },
    openingPrice: prices.opening,
    playerBudget: prices.market,
    baseFloor: prices.limit,
    startMood: Math.min(90, persona.startMood + moodBonus(points)),
    startPatience: persona.patience,
    maxConcessionPct: persona.concession,
    traits: [],
    rewardsGoodOffers: persona.rewardsGoodOffers,
    goodOfferSignals: persona.rewardsGoodOffers ? GOOD_SIGNALS : undefined,
    personaPrompt: persona.prompt + scene + (t.memory ? `\n\n# What you remember about this player\n${t.memory}` : ""),
    signatureLines: [],
    debriefLessons: [],
    priceStep: prices.step,
    floorPremium: 0.3,
    walkAwayMoodThreshold: persona.walkAwayMoodThreshold,
    rapportRefundsPatience: persona.rewardsGoodOffers,
    maxTurns: 14,
    greeting,
    greetingEn,
    fallbackLines: persona.fallback,
    reveal: { emoji: "💼", trait: { id: "Juragan", en: "Juragan" }, text: { id: "", en: "" } },
    debriefTip: { id: "", en: "" },
  };
}

