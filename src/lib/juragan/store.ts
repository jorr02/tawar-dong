import "server-only";
import { ensureAccount } from "@/lib/account/store";
import { sanitizeNickname } from "@/lib/game/nickname";
import { JURAGAN } from "./config";
import { energyNow } from "./energy";
import { rankBoard, type BoardRow, type Leaderboard } from "./leaderboard";
import { GOAL_ITEM, ITEMS, marketDay, nextPasarPagi, quickSellValue, quote, usageKey, type ItemId, type TradeSide } from "./market";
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
  /** Today's market day ("YYYY-MM-DD", starts 05:00 WIB) and when the next one starts. */
  day: string;
  nextPasarPagi: string;
  /** What you already used today of each place's stock or demand, keyed by usageKey(). */
  usage: Record<string, number>;
  inventory: { item: ItemId; qty: number; costTotal: number; value: number }[];
};

/**
 * Make sure the player, this month's season and their season state exist.
 * A new season state starts with Rp100.000 and a full tank, recorded as a "start" ledger line.
 */
export async function ensurePlayer(user: SignedInUser, now = new Date()): Promise<void> {
  const db = adminClient();
  const season = seasonFor(now);

  await ensureAccount(user);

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
  const day = marketDay(now);
  const [player, state, inventory, today] = await Promise.all([
    db.from("juragan_players").select("display_name").eq("id", userId).maybeSingle(),
    db
      .from("juragan_player_state")
      .select("cash, energy, energy_updated_at, goal_reached_at")
      .eq("player_id", userId)
      .eq("season_id", season.id)
      .maybeSingle(),
    db.from("juragan_inventory").select("item, qty, cost_total").eq("player_id", userId).eq("season_id", season.id).gt("qty", 0),
    db
      .from("juragan_ledger")
      .select("reason, meta")
      .eq("player_id", userId)
      .eq("season_id", season.id)
      .in("reason", ["buy", "sell"])
      .eq("meta->>day", day),
  ]);
  for (const r of [player, state, inventory, today]) if (r.error) throw r.error;
  if (!player.data || !state.data) return null;

  const usage: Record<string, number> = {};
  for (const row of today.data ?? []) {
    const meta = row.meta as { place?: string; item?: string; qty?: number };
    if (!meta.place || !meta.item) continue;
    const k = usageKey(meta.place, meta.item as ItemId, row.reason as TradeSide);
    usage[k] = (usage[k] ?? 0) + Number(meta.qty ?? 0);
  }

  const items = (inventory.data ?? [])
    .filter((r) => (r.item as string) in ITEMS)
    .map((r) => {
      const item = r.item as ItemId;
      const qty = Number(r.qty);
      return { item, qty, costTotal: Number(r.cost_total), value: qty * quickSellValue(day, item) };
    });

  const cash = Number(state.data.cash);
  const updatedAt = new Date(state.data.energy_updated_at as string);
  const e = energyNow(Number(state.data.energy), updatedAt, now);
  return {
    player: { name: player.data.display_name as string },
    season: { id: season.id, endsAt: season.endsAt.toISOString() },
    cash,
    netWorth: cash + items.reduce((sum, i) => sum + i.value, 0),
    energy: e.energy,
    maxEnergy: JURAGAN.maxEnergy,
    refillSeconds: JURAGAN.refillSeconds,
    energyStored: Number(state.data.energy),
    energyUpdatedAt: updatedAt.toISOString(),
    nextRefillAt: e.nextRefillAt?.toISOString() ?? null,
    goal: { name: JURAGAN.goal.name, price: JURAGAN.goal.price, reachedAt: (state.data.goal_reached_at as string | null) ?? null },
    day,
    nextPasarPagi: nextPasarPagi(now).toISOString(),
    usage,
    inventory: items,
  };
}

export type TradeError = "no_energy" | "no_cash" | "limit" | "no_stock" | "no_state" | "bad_input" | "not_traded_here";

export type TradeResult =
  | { ok: true; duplicate: boolean; side: TradeSide; item: ItemId; qty: number; unitPrice: number; total: number }
  | { ok: false; error: TradeError };

/**
 * A quick trade at today's posted price. The server sets the price and limit from the market;
 * the database function juragan_trade checks everything and applies it in one locked step.
 */
export async function trade(args: {
  userId: string;
  key: string;
  placeId: string;
  item: ItemId;
  qty: number;
  side: TradeSide;
  now?: Date;
  /** A haggled deal: its agreed unit price, the market day it was agreed on, and no extra energy. */
  haggled?: { unitPrice: number; day: string };
}): Promise<TradeResult> {
  const now = args.now ?? new Date();
  const day = args.haggled?.day ?? marketDay(now);
  const q = quote(day, args.placeId, args.item, args.side);
  if (!q) return { ok: false, error: "not_traded_here" };
  const unitPrice = args.haggled?.unitPrice ?? q.unitPrice;
  const { data, error } = await adminClient().rpc("juragan_trade", {
    p_player: args.userId,
    p_season: seasonFor(now).id,
    p_key: args.key,
    p_side: args.side,
    p_item: args.item,
    p_qty: args.qty,
    p_unit_price: unitPrice,
    p_place: q.place.id,
    p_day: day,
    p_daily_limit: q.dailyLimit,
    p_energy_cost: args.haggled ? 0 : JURAGAN.energyCost.quickTrade,
    p_max_energy: JURAGAN.maxEnergy,
    p_refill_seconds: JURAGAN.refillSeconds,
    p_goal_item: GOAL_ITEM,
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { ok: boolean; error: string | null };
  if (!row.ok) return { ok: false, error: (row.error ?? "bad_input") as TradeError };
  return {
    ok: true,
    duplicate: row.error === "duplicate",
    side: args.side,
    item: args.item,
    qty: args.qty,
    unitPrice,
    total: unitPrice * args.qty,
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
  reason: "buy" | "sell" | "order" | "adjust" | "haggle";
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

/** This season's board, ranked by net worth. Only players who traded at least once are on it. */
export async function loadLeaderboard(userId: string | null, now = new Date()): Promise<Leaderboard> {
  const { data, error } = await adminClient().rpc("juragan_leaderboard", { p_season: seasonFor(now).id });
  if (error) throw error;
  const rows: BoardRow[] = ((data ?? []) as Record<string, unknown>[]).map((r) => ({
    playerId: r.player_id as string,
    name: r.display_name as string,
    cash: Number(r.cash),
    goalReachedAt: (r.goal_reached_at as string | null) ?? null,
    inventory: Object.fromEntries(Object.entries((r.inventory ?? {}) as Record<string, unknown>).map(([k, v]) => [k, Number(v)])),
  }));
  return rankBoard(rows, marketDay(now), userId);
}
