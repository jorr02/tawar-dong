import "server-only";
import { sanitizeNickname } from "@/lib/game/nickname";
import { JURAGAN } from "./config";
import { energyNow } from "./energy";
import { seasonFor } from "./season";
import { adminClient, type SignedInUser } from "./supabase";

export type JuraganState = {
  player: { name: string };
  season: { id: string; endsAt: string };
  cash: number;
  netWorth: number;
  energy: number;
  maxEnergy: number;
  refillSeconds: number;
  /** Stored energy + when it was last counted, so the browser can tick the bar itself. */
  energyStored: number;
  energyUpdatedAt: string;
  nextRefillAt: string | null;
  goal: { name: { id: string; en: string }; price: number; reachedAt: string | null };
};

function displayName(raw: string): string {
  const clean = sanitizeNickname(raw.split(" ").slice(0, 2).join(" "));
  return clean.slice(0, 16);
}

/**
 * Make sure the player, this month's season and their season state exist.
 * A new season state starts with Rp100.000 and a full tank, recorded as a "start" ledger line.
 */
export async function ensurePlayer(user: SignedInUser, now = new Date()): Promise<void> {
  const db = adminClient();
  const season = seasonFor(now);

  const players = await db
    .from("juragan_players")
    .upsert({ id: user.id, display_name: displayName(user.name) }, { onConflict: "id", ignoreDuplicates: true });
  if (players.error) throw players.error;

  const seasons = await db
    .from("juragan_seasons")
    .upsert(
      { id: season.id, starts_at: season.startsAt.toISOString(), ends_at: season.endsAt.toISOString() },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (seasons.error) throw seasons.error;

  const state = await db
    .from("juragan_player_state")
    .upsert(
      {
        player_id: user.id,
        season_id: season.id,
        cash: JURAGAN.startingCash,
        energy: JURAGAN.maxEnergy,
        energy_updated_at: now.toISOString(),
      },
      { onConflict: "player_id,season_id", ignoreDuplicates: true },
    )
    .select("player_id");
  if (state.error) throw state.error;

  // Only for a brand-new season state: record the starting money so the ledger adds up.
  if (state.data && state.data.length > 0) {
    const start = await db.from("juragan_ledger").upsert(
      {
        player_id: user.id,
        season_id: season.id,
        idempotency_key: `start:${season.id}`,
        cash_delta: JURAGAN.startingCash,
        energy_cost: 0,
        reason: "start",
        cash_after: JURAGAN.startingCash,
      },
      { onConflict: "player_id,idempotency_key", ignoreDuplicates: true },
    );
    if (start.error) throw start.error;
  }
}

export async function loadState(userId: string, now = new Date()): Promise<JuraganState | null> {
  const db = adminClient();
  const season = seasonFor(now);
  const [player, state] = await Promise.all([
    db.from("juragan_players").select("display_name").eq("id", userId).maybeSingle(),
    db
      .from("juragan_player_state")
      .select("cash, energy, energy_updated_at, goal_reached_at")
      .eq("player_id", userId)
      .eq("season_id", season.id)
      .maybeSingle(),
  ]);
  if (player.error) throw player.error;
  if (state.error) throw state.error;
  if (!player.data || !state.data) return null;

  const cash = Number(state.data.cash);
  const updatedAt = new Date(state.data.energy_updated_at as string);
  const e = energyNow(Number(state.data.energy), updatedAt, now);
  return {
    player: { name: player.data.display_name as string },
    season: { id: season.id, endsAt: season.endsAt.toISOString() },
    cash,
    netWorth: cash, // + inventory from step 2
    energy: e.energy,
    maxEnergy: JURAGAN.maxEnergy,
    refillSeconds: JURAGAN.refillSeconds,
    energyStored: Number(state.data.energy),
    energyUpdatedAt: updatedAt.toISOString(),
    nextRefillAt: e.nextRefillAt?.toISOString() ?? null,
    goal: { name: JURAGAN.goal.name, price: JURAGAN.goal.price, reachedAt: (state.data.goal_reached_at as string | null) ?? null },
  };
}

export async function renamePlayer(userId: string, raw: string): Promise<string | null> {
  const clean = sanitizeNickname(raw);
  if (clean === "Kak" && raw.trim().toLowerCase() !== "kak") return null; // rejected input
  const res = await adminClient().from("juragan_players").update({ display_name: clean }).eq("id", userId);
  if (res.error) throw res.error;
  return clean;
}

export type ApplyResult =
  | { ok: true; duplicate: boolean; cash: number; energy: number; energyUpdatedAt: string }
  | { ok: false; error: "no_energy" | "no_cash" | "no_state" | "bad_input"; cash: number | null; energy: number | null };

/**
 * The only way money and energy change: one atomic database call (juragan_apply) that locks the
 * row, counts energy, checks cash, updates both and writes a ledger line. Used from step 2 on.
 */
export async function applyAction(args: {
  userId: string;
  key: string;
  cashDelta: number;
  energyCost: number;
  reason: "buy" | "sell" | "order" | "adjust";
  meta?: Record<string, unknown>;
  now?: Date;
}): Promise<ApplyResult> {
  const season = seasonFor(args.now ?? new Date());
  const { data, error } = await adminClient().rpc("juragan_apply", {
    p_player: args.userId,
    p_season: season.id,
    p_key: args.key,
    p_cash_delta: Math.round(args.cashDelta),
    p_energy_cost: args.energyCost,
    p_reason: args.reason,
    p_meta: args.meta ?? {},
    p_max_energy: JURAGAN.maxEnergy,
    p_refill_seconds: JURAGAN.refillSeconds,
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as {
    ok: boolean;
    error: string | null;
    cash: number | null;
    energy: number | null;
    energy_updated_at: string | null;
  };
  if (!row.ok) return { ok: false, error: row.error as "no_energy", cash: row.cash, energy: row.energy };
  return {
    ok: true,
    duplicate: row.error === "duplicate",
    cash: Number(row.cash),
    energy: Number(row.energy),
    energyUpdatedAt: row.energy_updated_at as string,
  };
}
