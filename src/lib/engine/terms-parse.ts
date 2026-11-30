// Reads payment and delivery terms that the player types in chat, so they count the same
// as picking them in the deal-terms dropdowns:
//
//   "termin bayar jadi 1 bulan"            → payment 30 days  → "Tempo 30 hari"
//   "pengiriman jadi 1 minggu aja"         → delivery 7 days  → "2 minggu" (fastest option)
//   "termin 3 minggu, pengiriman 3 minggu" → payment: cash (3 weeks < 30 days), delivery: 4 weeks
//   "cash aja" / "tunai"                   → payment cash
//
// Each duration is assigned to the payment or delivery keyword that comes closest before it
// in the same clause (falling back to one right after it), so "termin 3 minggu" can never be
// mistaken for delivery time.

import type { DealIssue } from "./types";

export type ParsedTerm = {
  issueId: string;
  optionId: string;
  /** What the player said, in days (0 = cash). */
  days: number;
  /** The player's words, e.g. "3 minggu". */
  phrase: string;
};

const PAYMENT_KW =
  /\b(?:termin|tempo|jatuh tempo|bayar\w*|pembayaran|payment|terms?|top|kredit|cicil\w*|net)\b/g;
const DELIVERY_KW =
  /\b(?:kirim\w*|pengiriman|delivery|deliver\w*|sampai|tiba|datang|ready|lead ?time|produksi|selesai|ship\w*)\b/g;
const CASH_RE = /\b(?:cash(?!\s*-?\s*flow)|tunai|lunas|cod|bayar (?:di ?muka|langsung))\b/;

const NUM_WORDS: Record<string, number> = {
  se: 1, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};
const UNIT_DAYS: Record<string, number> = {
  hari: 1, day: 1, days: 1, minggu: 7, week: 7, weeks: 7, pekan: 7, bulan: 30, month: 30, months: 30,
};

// "30 hari", "2 minggu", "1 bulan", "seminggu", "sebulan", "dua minggu", "net 30", "net30"
const DURATION_RE =
  /\b(?:(\d{1,3})\s*-?\s*|(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|one|two|three|four|five|six|seven|eight|nine|ten)\s+|(se))(hari|days?|minggu|weeks?|pekan|bulan|months?)\b|\bnet\s?(\d{2,3})\b/g;

/** Split a message into clauses so keywords only apply to their own part of the sentence. */
function clauses(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[,;.!?\n]+|\b(?:dan|tapi|terus|lalu|plus|sama|kalau|trus)\b/)
    .map((c) => c.trim())
    .filter(Boolean);
}

function lastIndexOf(re: RegExp, text: string): number {
  let last = -1;
  for (const m of text.matchAll(re)) last = m.index;
  return last;
}

function firstIndexOf(re: RegExp, text: string): number {
  re.lastIndex = 0;
  const m = re.exec(text);
  re.lastIndex = 0;
  return m ? m.index : -1;
}

/** Payment: the most generous option the promise actually covers (3 weeks of credit isn't "30 days"). */
function paymentOption(issue: DealIssue, days: number): string {
  const fits = issue.options.filter((o) => (o.days ?? 0) <= days).sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
  return (fits[0] ?? issue.options[0]).id;
}

/**
 * Delivery: the fastest option the promise satisfies (delivering in 1 week satisfies "2 weeks").
 * A few days of slack so "sebulan" (30 days) counts as "4 minggu" (28), the way people mean it.
 */
const DELIVERY_SLACK_DAYS = 3;
function deliveryOption(issue: DealIssue, days: number): string {
  const sorted = [...issue.options].sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  const fits = sorted.find((o) => (o.days ?? 0) + DELIVERY_SLACK_DAYS >= days);
  return (fits ?? sorted[sorted.length - 1]).id;
}

export function parseTermsFromText(message: string, issues: DealIssue[]): ParsedTerm[] {
  const payment = issues.find((i) => i.kind === "payment");
  const delivery = issues.find((i) => i.kind === "delivery");
  // Best candidate per kind: a keyword right before the duration beats one after it.
  const best: Record<"payment" | "delivery", (ParsedTerm & { priority: number }) | undefined> = { payment: undefined, delivery: undefined };

  const consider = (kind: "payment" | "delivery", days: number, phrase: string, priority: number) => {
    const issue = kind === "payment" ? payment : delivery;
    if (!issue) return;
    const current = best[kind];
    if (current && current.priority >= priority) return; // keep the first, strongest mention
    const optionId = kind === "payment" ? paymentOption(issue, days) : deliveryOption(issue, days);
    best[kind] = { issueId: issue.id, optionId, days, phrase, priority };
  };

  for (const clause of clauses(message)) {
    if (CASH_RE.test(clause) && payment) consider("payment", 0, clause.match(CASH_RE)![0], 3);

    for (const m of clause.matchAll(DURATION_RE)) {
      const [phrase, digits, word, se, unit, netDays] = m;
      let days: number;
      if (netDays) days = Number(netDays);
      else {
        const n = digits ? Number(digits) : word ? NUM_WORDS[word] : se ? 1 : NaN;
        days = n * (UNIT_DAYS[unit] ?? NaN);
      }
      if (!Number.isFinite(days) || days < 0 || days > 365) continue;

      const before = clause.slice(0, m.index);
      const after = clause.slice(m.index + phrase.length);
      const payBefore = netDays ? m.index : lastIndexOf(PAYMENT_KW, before);
      const delBefore = lastIndexOf(DELIVERY_KW, before);
      if (payBefore >= 0 || delBefore >= 0) {
        consider(payBefore > delBefore ? "payment" : "delivery", days, phrase.trim(), 2);
        continue;
      }
      const payAfter = firstIndexOf(PAYMENT_KW, after);
      const delAfter = firstIndexOf(DELIVERY_KW, after);
      if (payAfter >= 0 || delAfter >= 0) {
        const kind = payAfter >= 0 && (delAfter < 0 || payAfter < delAfter) ? "payment" : "delivery";
        consider(kind, days, phrase.trim(), 1);
      }
    }
  }

  return [best.payment, best.delivery]
    .filter((t): t is ParsedTerm & { priority: number } => Boolean(t))
    .map((t) => ({ issueId: t.issueId, optionId: t.optionId, days: t.days, phrase: t.phrase }));
}
