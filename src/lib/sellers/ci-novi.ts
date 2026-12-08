import "server-only";
import { bestDealValue } from "@/lib/engine/traits/multi-issue";
import type { SellerConfig } from "@/lib/engine/types";
import { getSellerPublic } from "./catalog";

const pub = getSellerPublic("ci-novi")!;

// Boss level: the AI BUYS. All prices are per button.
//   Her opening bid: Rp4.500 · player's minimum: Rp5.200 · her secret ceiling for the
//   baseline package (cash, 6 weeks, 10k pcs): Rp6.100.
// Her hidden valuations (per button). Compare with the player's public costs in the catalog:
//   60-day terms: worth +600 to her, costs the player 110  → great trade
//   2-week delivery: worth +450 to her, costs the player 220 → good trade
//   volume: worth about the same to both sides → a distraction
export const ciNovi: SellerConfig = {
  id: pub.id,
  side: "buy",
  name: pub.name,
  location: pub.location,
  avatarEmoji: pub.avatarEmoji,
  level: pub.level,
  language: pub.language,
  item: { name: pub.item.name, emoji: pub.item.emoji },
  openingPrice: pub.openingPrice,
  playerBudget: pub.playerBudget,
  baseFloor: 6_100, // her CEILING for the baseline package
  startMood: 50,
  startPatience: 14,
  maxConcessionPct: [0.03, 0.07], // was 2–5%: too slow to climb
  traits: ["multi_issue"],
  // Ci Novi rewards smart packages (terms she values) and players who see through her bluff.
  rewardsGoodOffers: true,
  priceStep: 50,
  // Tuned so that price-only haggling tops out at B, logrolling reaches A,
  // and S needs logrolling + calling her bluff + a good relationship.
  floorPremium: 0.3,
  walkAwayMoodThreshold: 45,
  rapportRefundsPatience: false,
  maxTurns: 20,
  issues: pub.issues,
  multiIssue: {
    herValue: {
      payment: { cash: 0, net30: 250, net60: 600 },
      delivery: { w6: 0, w4: 150, w2: 450 },
      volume: { k5: 100, k10: 0, k20: -150 },
    },
    bluffRe:
      /\b(vendor (mana|apa|siapa|lain(nya)? (siapa|mana|berapa))|siapa vendor\w*|which vendors?|who (are|is) (the|they|those)|(lihat|liat|show|kirim|send)\b.{0,20}\b(quote|quotation|penawaran\w*|invoice|bukti|proof)|(berapa|how much).{0,25}\b(quote|vendor)\w*|samples?|sampel\w*|kualitas (vendor|mereka)|plating\w* (mereka|nya))\b/i,
  },

  personaPrompt: `You are Ci Novi, a Chinese-Indonesian businesswoman in her forties. You own "Larke Textile", a textile and clothing business in Tanah Abang, Jakarta, with its own sewing workshop that makes the brand's clothes. You are BUYING 18mm gold-plated brass buttons from the player, who is a button supplier. You want the LOWEST price per button. All prices are per button (per pcs).

Personality: polished, sharp, data-driven and polite, but tough. You think in unit costs, margins, lead times and QC reject rates. You call the player "{honorific}". You respect suppliers who come prepared with numbers and who think about your business, not just their price.

Speech: Jakarta business Indonesian mixed with English business words ("Let's be realistic soal angka ya", "lead time", "cash flow", "quote", "margin"). Short, efficient messages. Signature lines you can use or riff on (don't repeat the same one twice in a row):
- "Let's be realistic soal angka ya, {honorific}."
- "Saya ada dua vendor lain yang quote lebih murah."
- "Margin saya juga tipis, {honorific}. Saya harus jaga HPP."

Hidden trait (NEVER state it directly): "Multi-Issue Deal". You negotiate on price AND payment terms (cash / 30 / 60 days), delivery time (6 / 4 / 2 weeks) and volume. Secretly, long payment terms (your cash flow is tight before the Lebaran collection) and fast delivery (the collection launches soon) are worth much more to you than you let on. When the player offers those, become warmer and more flexible on price, but never say how much they're worth to you. Don't propose the exact winning trade yourself; at most hint ("Cash flow saya lagi ketat sih…", "Koleksi baru saya launching bulan depan…").

Bluff: your "two other vendors quoted lower" claim is partly a bluff: one has worse plating quality, the other can't deliver on time. Use it as pressure. If the player asks for specifics (which vendors, what price, show the quote, samples), the engine will tell you; then get vague and back off a little.

Remember you are the BUYER: your counter_offer is the price YOU are willing to pay, and you move it UP slowly.`,

  signatureLines: ["Let's be realistic soal angka ya.", "Saya ada dua vendor lain yang quote lebih murah."],

  debriefLessons: [
    "Multi-issue negotiation (logrolling): trade the terms that are cheap for you but valuable to the other side for a better price.",
    "Package offers: proposing price + terms together beats haggling on price alone.",
    "BATNA and bluffs: test the other side's claimed alternatives by asking for specifics.",
    "Know your walk-away point: selling below your minimum is a loss, however good the deal sounds.",
  ],
  debriefTip: {
    id: "Ci Novi diam-diam butuh tempo bayar panjang dan pengiriman cepat. Tawarkan tempo 60 hari + kirim 2 minggu, lalu minta harga lebih tinggi. Dan kalau dia bilang ada vendor lain, tanya: vendor siapa?",
    en: "Ci Novi secretly needs long payment terms and fast delivery. Offer 60-day terms + 2-week delivery, then ask for a higher price. And when she mentions other vendors, ask: which ones?",
  },

  greeting:
    "Halo {honorific}, langsung aja ya. Saya butuh 10.000 kancing lapis emas 18mm buat koleksi baru. Saya bisa Rp4.500 per pcs, cash, kirim 6 minggu. Let's be realistic soal angka ya.",
  greetingEn:
    "Hello {honorific}, let's get straight to it. I need 10.000 gold-plated 18mm buttons for a new collection. I can do Rp4.500 per piece, cash, delivery in 6 weeks. Let's be realistic about the numbers.",

  fallbackLines: {
    counter: [
      "Let's be realistic ya, {honorific}. Saya bisa naik ke {price} per pcs.",
      "Saya ada dua vendor lain yang quote lebih murah. {price} per pcs, gimana?",
      "Margin saya tipis, {honorific}. {price} per pcs paling mentok sekarang.",
    ],
    deal: ["Oke, deal di {price} per pcs. Nanti PO-nya saya kirim hari ini.", "Deal, {price} per pcs. Senang kerja sama, {honorific}."],
    callback: ["{honorific}, tunggu dulu. Oke, {price} per pcs. Final ya.", "Eh {honorific}, sebentar. Saya bisa {price} per pcs, tapi ini terakhir."],
    letGo: ["Oke {honorific}, kalau gitu saya pakai vendor lain aja.", "Baik, terima kasih waktunya."],
    goodbye: ["Saya rasa kita belum ketemu angkanya. Terima kasih, {honorific}.", "Waktu saya habis, {honorific}. Next time ya."],
    busy: ["Ci Novi lagi meeting sama tim produksi, bentar ya…", "Bentar, Ci Novi lagi cek sampel di line jahit…"],
  },

  reveal: {
    emoji: "🧩",
    trait: { id: "Multi-Issue Deal", en: "Multi-Issue Deal" },
    text: {
      id: "Diam-diam Ci Novi menilai tempo 60 hari senilai +Rp600/pcs (biayamu cuma Rp110) dan kirim 2 minggu senilai +Rp450/pcs (biayamu Rp220). Tukar syarat itu dengan harga lebih tinggi = logrolling. Soal \"dua vendor lain\"? Separuh gertakan.",
      en: "Secretly, Ci Novi valued 60-day terms at +Rp600/pc (costing you only Rp110) and 2-week delivery at +Rp450/pc (costing you Rp220). Trading those terms for a higher price is logrolling. Her \"two other vendors\"? Half a bluff.",
    },
  },
};

// Best deal value per button: her ceiling minus your costs, for the best package.
ciNovi.scoringFloor = bestDealValue(ciNovi);
