// Parse Indonesian-style prices out of free chat text.
//
//   "150 aja ya bu"           → 150.000   (short numbers scale to the seller's price range)
//   "150rb" / "150k" / "150 ribu" → 150.000
//   "1,2jt" / "1.2 juta"      → 1.200.000
//   "Rp150.000" / "150,000"   → 150.000
//   "seratus lima puluh ribu" → 150.000
//   "10,5" at a motorbike dealer → 10.500.000

export type PriceContext = {
  /** The seller's opening price, used to scale bare numbers ("150" → 150.000). */
  openingPrice: number;
};

export type PriceCandidate = { value: number; index: number; explicitUnit: boolean };

const UNIT_MULTIPLIERS: Record<string, number> = {
  k: 1_000,
  rb: 1_000,
  ribu: 1_000,
  rebu: 1_000,
  ewu: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
  m: 1_000_000,
  mio: 1_000_000,
};

// number, then optional unit. Units must not be followed by more letters ("150 kilo" is not 150k).
// The lookbehind/lookahead stop a match from starting or ending in the middle of a longer
// number (e.g. reading "100" out of "1000pcs"). The lookbehind also skips digits glued to
// the end of a word: Indonesian word repetition like "temen2", "kata2", "pelan2" is not a price.
const NUMBER_RE =
  /(?<![\d.,a-z])(rp\.?\s*|idr\s*)?(\d+(?:[.,]\d+)*)\s*(k|rb|ribu|rebu|ewu|jt|juta|mio|m)?(?![a-z\d])/gi;

// Numbers that are quantities or durations, not prices: "1 pack", "1000pcs", "kirim 2 minggu",
// "tempo 60 hari", "diskon 10%". Only applied when the number has no Rp / rb / jt.
const QUANTITY_AFTER =
  /^\s*(?:%|(?:pcs|pc|pieces?|pack|pak|biji|buah|lusin|kodi|units?|items?|potong|pasang|lembar|box|dus|karton|kg|gram|gr|meter|cm|mm|minggu|hari|bulan|tahun|jam|menit|detik|weeks?|days?|months?|years?|hours?|persen|percent|kali|orang|x)(?![a-z]))/;
const QUANTITY_BEFORE = /(?:\b(?:jam|pukul|isi|qty|sebanyak|jumlah|nomor|tempo|termin|ke)\s*-?\s*)$/;

function parseNumericToken(raw: string): number {
  // "150.000" / "150,000" / "1.250.000" → thousands separators
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) {
    return Number(raw.replace(/[.,]/g, ""));
  }
  // "1,2" / "1.5" / "10,5" → decimal
  if (/^\d+[.,]\d+$/.test(raw)) {
    return Number(raw.replace(",", "."));
  }
  return Number(raw.replace(/[.,]/g, ""));
}

/** Scale a bare number (no unit) to the seller's price range. */
export function scaleBareNumber(value: number, ctx: PriceContext): number {
  if (value >= 1000) return value;
  // Million-range sellers (motorbikes): "10,5" or "11" means juta. A tiny bare number
  // ("2" for a Rp12,5 juta bike) is almost never a price, so it's only read as juta when
  // it's at least a quarter of the opening price; "2 juta" with the unit still counts.
  const openingInMillions = ctx.openingPrice / 1_000_000;
  if (
    ctx.openingPrice >= 2_000_000 &&
    value < 1000 &&
    value <= openingInMillions * 3 &&
    value >= openingInMillions * 0.25
  ) {
    return Math.round(value * 1_000_000);
  }
  return Math.round(value * 1_000);
}

// ---------- Indonesian number words ----------

const DIGITS: Record<string, number> = {
  satu: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
};

const NUMBER_WORDS = new Set([
  ...Object.keys(DIGITS),
  "se",
  "sepuluh",
  "sebelas",
  "seratus",
  "seribu",
  "sejuta",
  "belas",
  "puluh",
  "ratus",
  "ribu",
  "juta",
  "setengah",
]);

/** Parse a run of Indonesian number words. Returns null if none found. */
export function parseNumberWords(text: string): { value: number; hasUnit: boolean; index: number } | null {
  const words = [...text.toLowerCase().matchAll(/[a-z]+/g)];
  let best: { value: number; hasUnit: boolean; index: number } | null = null;

  let i = 0;
  while (i < words.length) {
    if (!NUMBER_WORDS.has(words[i][0]) || words[i][0] === "se") {
      i++;
      continue;
    }
    const startIndex = words[i].index ?? 0;
    let total = 0;
    let current = 0;
    let last = 0;
    let hasUnit = false;
    let consumed = 0;
    let half = false;
    let hasNumberWord = false;

    while (i < words.length && NUMBER_WORDS.has(words[i][0])) {
      const w = words[i][0];
      if (w !== "ribu" && w !== "juta") hasNumberWord = true;
      if (w in DIGITS) last = DIGITS[w];
      else if (w === "sepuluh") current += 10;
      else if (w === "sebelas") current += 11;
      else if (w === "seratus") current += 100;
      else if (w === "belas") {
        current += 10 + last;
        last = 0;
      } else if (w === "puluh") {
        current += last * 10;
        last = 0;
      } else if (w === "ratus") {
        current += last * 100;
        last = 0;
      } else if (w === "setengah") half = true;
      else if (w === "seribu") {
        total += 1000;
        hasUnit = true;
      } else if (w === "ribu") {
        total += (current + last || (half ? 0.5 : 1)) * 1000;
        current = 0;
        last = 0;
        half = false;
        hasUnit = true;
      } else if (w === "sejuta") {
        total += 1_000_000;
        hasUnit = true;
      } else if (w === "juta") {
        total += (current + last || (half ? 0.5 : 1)) * 1_000_000;
        current = 0;
        last = 0;
        half = false;
        hasUnit = true;
      }
      consumed++;
      i++;
    }
    const value = total + current + last;
    // A lone "ribu"/"juta" (as in "1.2 juta") is a unit for the digits, not a number by itself.
    if (consumed > 0 && value > 0 && hasNumberWord) best = { value, hasUnit, index: startIndex };
  }
  return best;
}

/** Every price-like number in the text, scaled to rupiah. */
export function findPriceCandidates(text: string, ctx: PriceContext): PriceCandidate[] {
  const candidates: PriceCandidate[] = [];
  const lower = text.toLowerCase();

  for (const match of lower.matchAll(NUMBER_RE)) {
    const [, currency, rawNum, unit] = match;
    // Skip clock times like 17:45 and things like "2 baju" handled by plausibility filter.
    const before = lower[match.index - 1];
    const after = lower[match.index + match[0].length];
    if (before === ":" || after === ":") continue;
    const n = parseNumericToken(rawNum);
    if (!Number.isFinite(n) || n <= 0) continue;
    if (!currency && !unit) {
      const end = match.index + match[0].length;
      if (QUANTITY_AFTER.test(lower.slice(end)) || QUANTITY_BEFORE.test(lower.slice(0, match.index))) continue;
    }
    const value = unit ? Math.round(n * UNIT_MULTIPLIERS[unit.toLowerCase()]) : scaleBareNumber(n, ctx);
    candidates.push({ value, index: match.index, explicitUnit: Boolean(unit) || Boolean(currency) || n >= 1000 });
  }

  const words = parseNumberWords(lower);
  if (words) {
    const value = words.hasUnit ? words.value : scaleBareNumber(words.value, ctx);
    candidates.push({ value, index: words.index, explicitUnit: words.hasUnit });
  }

  return candidates.sort((a, b) => a.index - b.index);
}

/**
 * The player's offer in a message, or null. Only plausible prices count
 * (5%–300% of the opening price), so "2 baju" or "jam 5" are ignored.
 * When several prices appear, the last one wins ("dari 350 jadi 200 ya" → 200).
 */
export function parsePrice(text: string, ctx: PriceContext): number | null {
  const plausible = findPriceCandidates(text, ctx).filter(
    (c) => c.value >= ctx.openingPrice * 0.05 && c.value <= ctx.openingPrice * 3,
  );
  if (plausible.length === 0) return null;
  return plausible[plausible.length - 1].value;
}

export function formatRupiah(value: number): string {
  return "Rp" + Math.round(value).toLocaleString("id-ID").replace(/,/g, ".");
}
