import "server-only";
import { BADGES, type Progress } from "@/lib/game/badges";
import type { BadgeId } from "@/lib/engine/scoring";
import { sanitizeNickname } from "@/lib/game/nickname";
import { juraganConfigured } from "@/lib/juragan/supabase";
import { adminClient, type SignedInUser } from "@/lib/juragan/supabase";
import { SELLERS_PUBLIC } from "@/lib/sellers/catalog";

// One account for the whole game (story mode + Mode Juragan). Story progress lives in
// tawar_story_progress; the unlock-all cheat is a flag on the player row.

export { juraganConfigured as accountsConfigured };

export type Account = { name: string; progress: Progress; unlockAll: boolean };

const GRADES = new Set(["S", "A", "B", "C", "D"]);
const SELLER_IDS = new Set(SELLERS_PUBLIC.map((s) => s.id));

export function displayName(raw: string): string {
  return sanitizeNickname(raw.split(" ").slice(0, 2).join(" ")).slice(0, 16);
}

/** Make sure the player row exists (first sign-in). */
export async function ensureAccount(user: SignedInUser): Promise<void> {
  const res = await adminClient()
    .from("juragan_players")
    .upsert({ id: user.id, display_name: displayName(user.name) }, { onConflict: "id", ignoreDuplicates: true });
  if (res.error) throw res.error;
}

/** Keep only known levels, grades and badges from progress sent by the browser. */
export function cleanProgress(raw: unknown): Progress {
  const out: Progress = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [sellerId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!SELLER_IDS.has(sellerId) || !entry || typeof entry !== "object") continue;
    const e = entry as { bestGrade?: unknown; badges?: unknown };
    const bestGrade = typeof e.bestGrade === "string" && GRADES.has(e.bestGrade) ? e.bestGrade : null;
    const badges = Array.isArray(e.badges)
      ? [...new Set(e.badges.filter((b): b is BadgeId => typeof b === "string" && b in BADGES))]
      : [];
    if (bestGrade || badges.length) out[sellerId] = { bestGrade, badges };
  }
  return out;
}

export async function loadAccount(userId: string): Promise<Account | null> {
  const db = adminClient();
  const [player, rows] = await Promise.all([
    db.from("juragan_players").select("display_name, unlock_all").eq("id", userId).maybeSingle(),
    db.from("tawar_story_progress").select("seller_id, best_grade, badges").eq("player_id", userId),
  ]);
  if (player.error) throw player.error;
  if (rows.error) throw rows.error;
  if (!player.data) return null;
  const progress: Progress = {};
  for (const r of rows.data ?? []) {
    progress[r.seller_id as string] = { bestGrade: (r.best_grade as string | null) ?? null, badges: (r.badges as BadgeId[]) ?? [] };
  }
  return { name: player.data.display_name as string, progress: cleanProgress(progress), unlockAll: Boolean(player.data.unlock_all) };
}

/** Merge progress into the account: best grade wins, badges add up, unlock-all only turns on. */
export async function mergeProgress(userId: string, progress: Progress, unlockAll: boolean): Promise<void> {
  const db = adminClient();
  const saves = Object.entries(progress).map(([sellerId, p]) =>
    db.rpc("tawar_save_story", { p_player: userId, p_seller: sellerId, p_grade: p.bestGrade, p_badges: p.badges }),
  );
  const results = await Promise.all(saves);
  for (const r of results) if (r.error) throw r.error;
  if (unlockAll) {
    const r = await db.from("juragan_players").update({ unlock_all: true }).eq("id", userId);
    if (r.error) throw r.error;
  }
}
