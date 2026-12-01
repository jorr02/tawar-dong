import type { BadgeId } from "@/lib/engine/scoring";

export const BADGES: Record<BadgeId, { emoji: string; name: string; desc: { id: string; en: string }; hidden?: boolean }> = {
  langganan: { emoji: "🏠", name: "Langganan", desc: { id: "Deal dengan mood penjual ≥ 80", en: "Closed a deal with the seller's mood ≥ 80" } },
  ditarik_balik: { emoji: "🚶", name: "Ditarik Balik", desc: { id: "Pura-pura pergi, dipanggil balik, lalu deal", en: "Walked away, got called back, then closed" } },
  kilat: { emoji: "⚡", name: "Kilat", desc: { id: "Deal dalam ≤ 4 giliran", en: "Deal in 4 turns or fewer" } },
  bundle_master: { emoji: "🧠", name: "Bundle Master", desc: { id: "Bundling yang bikin harga turun", en: "A bundle that brought the price down" } },
  respect: { emoji: "🎩", name: "Respect", desc: { id: "Deal tanpa sekali pun menghina", en: "A deal without a single insult" } },
  nice_try_hacker: { emoji: "🕵️", name: "Nice Try, Hacker", desc: { id: "Mencoba prompt injection. Harganya tetap aman 😉", en: "Tried a prompt injection. The prices stayed safe 😉" }, hidden: true },
  maghrib_hunter: { emoji: "🌅", name: "Maghrib Hunter", desc: { id: "Deal dengan Bu Siti setelah 17:45", en: "Closed with Bu Siti after 17:45" } },
};

const PROGRESS_KEY = "tawar-dong:progress";

export type Progress = Record<string, { bestGrade: string | null; badges: BadgeId[] }>;

export function loadProgress(): Progress {
  try {
    return JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "{}") as Progress;
  } catch {
    return {};
  }
}

const ORDER = ["S", "A", "B", "C", "D"];

type Entry = Progress[string];

/** Best grade wins (S best … D worst), badges add up. */
export function mergeEntry(a: Entry | undefined, b: Entry | undefined): Entry {
  const ga = a?.bestGrade ?? null;
  const gb = b?.bestGrade ?? null;
  const bestGrade = ga === null ? gb : gb === null ? ga : ORDER.indexOf(ga) <= ORDER.indexOf(gb) ? ga : gb;
  return { bestGrade, badges: [...new Set([...(a?.badges ?? []), ...(b?.badges ?? [])])] };
}

export function mergeProgress(a: Progress, b: Progress): Progress {
  const out: Progress = {};
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) out[id] = mergeEntry(a[id], b[id]);
  return out;
}

export function storeProgress(p: Progress) {
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    /* storage blocked */
  }
}

/** Save one round's result on this browser; returns the level's merged entry. */
export function saveResult(sellerId: string, grade: string | null, badges: BadgeId[]): Entry {
  const p = loadProgress();
  p[sellerId] = mergeEntry(p[sellerId], { bestGrade: grade, badges });
  storeProgress(p);
  return p[sellerId];
}

const UNLOCK_ALL_KEY = "tawar-dong:unlock-all";

/** Turn "unlock every level" on or off for this browser (the hesoyam cheat, or ?unlock=all). */
export function setUnlockAll(on: boolean) {
  try {
    if (on) window.localStorage.setItem(UNLOCK_ALL_KEY, "1");
    else window.localStorage.removeItem(UNLOCK_ALL_KEY);
  } catch {
    /* storage blocked: unlock lasts for this page only */
  }
}

/** Testing aid: /map?unlock=all opens every available level on this browser (?unlock=none resets). */
export function readUnlockAll(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("unlock");
    if (q === "all") window.localStorage.setItem(UNLOCK_ALL_KEY, "1");
    if (q === "none") window.localStorage.removeItem(UNLOCK_ALL_KEY);
    return window.localStorage.getItem(UNLOCK_ALL_KEY) === "1";
  } catch {
    return false;
  }
}
