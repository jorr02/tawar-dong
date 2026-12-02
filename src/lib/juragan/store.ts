import "server-only";
import { ensureAccount } from "@/lib/account/store";
import { sanitizeNickname } from "@/lib/game/nickname";
import { JURAGAN } from "./config";
import { energyNow } from "./energy";
import { rankBoard, type BoardRow, type Leaderboard } from "./leaderboard";
import { MAX_OPEN_ORDERS, openOrders, orderBoard, orderById, type OrderView } from "./orders";
import { EMPTY_RELATION, POINTS, stockBonus, type Outcome, type Relation } from "./relations";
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
  /** Langganan with each character this season (missing = Baru, never traded). */
  relations: Record<string, Relation>;
  /** Today's order offers plus the ones you accepted (see orders.ts). */
  orders: OrderView[];
};

const REL_COLUMNS = "place, points, deals, haggles, last_side, last_item, last_qty, last_price, last_outcome, last_at";

function toRelation(r: Record<string, unknown>): Relation {
  return {
    points: Number(r.points ?? 0),
    deals: Number(r.deals ?? 0),
    haggles: Number(r.haggles ?? 0),
    last:
      r.last_item && r.last_side && r.last_outcome
        ? {
            side: r.last_side as TradeSide,
            item: r.last_item as ItemId,
            qty: Number(r.last_qty ?? 1),
            price: Number(r.last_price ?? 0),
            outcome: r.last_outcome as Outcome,
            at: r.last_at as string,
          }
        : null,
  };
}

/** Langganan with one character this season. */
export async function loadRelation(userId: string, placeId: string, now = new Date()): Promise<Relation> {
  const { data, error } = await adminClient()
    .from("juragan_relationships")
    .select(REL_COLUMNS)
    .eq("player_id", userId)
    .eq("season_id", seasonFor(now).id)
    .eq("place", placeId)
    .maybeSingle();
  if (error) throw error;
  return data ? toRelation(data) : EMPTY_RELATION;
}

/** Add (or take) langganan points after a trade or haggle; counted once per key. */
export async function relate(args: {
  userId: string;
  placeId: string;
  key: string;
  points: number;
  deal: boolean;
  haggle: boolean;
  side: TradeSide;
  item: ItemId;
  qty: number;
  price: number;
  outcome: Outcome;
  now?: Date;
}): Promise<void> {
  const { error } = await adminClient().rpc("juragan_relate", {
    p_player: args.userId,
    p_season: seasonFor(args.now ?? new Date()).id,
    p_place: args.placeId,
    p_key: args.key,
    p_points: args.points,
    p_deal: args.deal,
    p_haggle: args.haggle,
    p_side: args.side,
    p_item: args.item,
    p_qty: args.qty,
    p_price: args.price,
    p_outcome: args.outcome,
  });
  if (error) throw error;
}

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
  const [player, state, inventory, today, rels, orderRows] = await Promise.all([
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
    db.from("juragan_relationships").select(REL_COLUMNS).eq("player_id", userId).eq("season_id", season.id),
    db.from("juragan_ledger").select("idempotency_key").eq("player_id", userId).eq("season_id", season.id).like("idempotency_key", "order%"),
  ]);
  for (const r of [player, state, inventory, today, rels, orderRows]) if (r.error) throw r.error;

  // Orders: accepted / delivered come from the ledger. A missed deadline costs langganan once.
  const accepted = new Set<string>();
  const delivered = new Set<string>();
  for (const r of orderRows.data ?? []) {
    const key = r.idempotency_key as string;
    if (key.startsWith("order-accept:")) accepted.add(key.slice("order-accept:".length));
    else if (key.startsWith("order:")) delivered.add(key.slice("order:".length));
  }
  const orders = orderBoard(userId, day, now, accepted, delivered);
  for (const o of orders.filter((x) => x.status === "missed")) {
    await relate({
      userId,
      placeId: o.place,
      key: `order-miss:${o.id}`,
      points: POINTS.missedOrder,
      deal: false,
      haggle: false,
      side: "sell",
      item: o.item,
      qty: o.qty,
      price: o.unitPrice,
      outcome: "no_deal",
      now,
    }).catch((err) => console.error("order miss failed:", err instanceof Error ? err.message : err));
  }
  // Read relationships after any penalty above, so the market shows the new level.
  const relRows = orders.some((x) => x.status === "missed")
    ? await db.from("juragan_relationships").select(REL_COLUMNS).eq("player_id", userId).eq("season_id", season.id)
    : rels;
  if (relRows.error) throw relRows.error;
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
    relations: Object.fromEntries((relRows.data ?? []).map((r) => [r.place as string, toRelation(r)])),
    orders,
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
  // Langganan: regulars get extra daily stock / demand.
  const rel = await loadRelation(args.userId, args.placeId, now);
  const q = quote(day, args.placeId, args.item, args.side, stockBonus(rel.points, args.item));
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
  // A quick trade with the character is +1 langganan. Dumping stock back ("lempar") isn't, and a
  // haggled deal is counted when the haggle ends.
  const proper = args.side === "buy" ? q.place.kind === "seller" : q.place.kind === "buyer";
  if (!args.haggled && proper && row.error !== "duplicate") {
    await relate({
      userId: args.userId,
      placeId: q.place.id,
      key: `rel:${args.key}`,
      points: POINTS.quickTrade,
      deal: true,
      haggle: false,
      side: args.side,
      item: args.item,
      qty: args.qty,
      price: unitPrice,
      outcome: "deal",
      now,
    }).catch((err) => console.error("relate failed:", err instanceof Error ? err.message : err));
  }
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

export type OrderError = "not_found" | "not_offered" | "too_many" | "not_accepted" | "late" | "done" | TradeError;
export type OrderResult = { ok: true; total: number } | { ok: false; error: OrderError };

/** Accept one of today's order offers (free; at most MAX_OPEN_ORDERS open at a time). */
export async function acceptOrder(userId: string, id: string, now = new Date()): Promise<OrderResult> {
  const state = await loadState(userId, now);
  if (!state) return { ok: false, error: "no_state" };
  const view = state.orders.find((o) => o.id === id);
  if (!view) return { ok: false, error: "not_found" };
  if (view.status === "accepted") return { ok: true, total: view.total };
  if (view.status !== "offered") return { ok: false, error: "not_offered" };
  if (openOrders(state.orders) >= MAX_OPEN_ORDERS) return { ok: false, error: "too_many" };
  const res = await applyAction({
    userId,
    key: `order-accept:${id}`,
    cashDelta: 0,
    energyCost: 0,
    reason: "adjust",
    meta: { order: id, place: view.place, item: view.item, qty: view.qty },
    now,
  });
  return res.ok ? { ok: true, total: view.total } : { ok: false, error: res.error };
}

/** Deliver an accepted order from the gudang: ⚡1, paid at the order price, +3 langganan. */
export async function deliverOrder(userId: string, id: string, now = new Date()): Promise<OrderResult> {
  const order = orderById(userId, id);
  if (!order) return { ok: false, error: "not_found" };
  const state = await loadState(userId, now);
  if (!state) return { ok: false, error: "no_state" };
  const view = state.orders.find((o) => o.id === id);
  if (!view) return { ok: false, error: "not_found" };
  if (view.status === "delivered") return { ok: false, error: "done" };
  if (view.status === "missed") return { ok: false, error: "late" };
  if (view.status !== "accepted") return { ok: false, error: "not_accepted" };

  const { data, error } = await adminClient().rpc("juragan_trade", {
    p_player: userId,
    p_season: seasonFor(now).id,
    p_key: `order:${id}`,
    p_side: "sell",
    p_item: order.item,
    p_qty: order.qty,
    p_unit_price: order.unitPrice,
    // Not the buyer's own id, so an order never uses up their daily demand.
    p_place: `order:${order.place}`,
    p_day: state.day,
    p_daily_limit: null,
    p_energy_cost: JURAGAN.energyCost.quickTrade,
    p_max_energy: JURAGAN.maxEnergy,
    p_refill_seconds: JURAGAN.refillSeconds,
    p_goal_item: GOAL_ITEM,
  });
  if (error) throw error;
  const row = (Array.isArray(data) ? data[0] : data) as { ok: boolean; error: string | null };
  if (!row.ok) return { ok: false, error: (row.error ?? "bad_input") as TradeError };
  await relate({
    userId,
    placeId: order.place,
    key: `rel:order:${id}`,
    points: POINTS.orderDelivered,
    deal: true,
    haggle: false,
    side: "sell",
    item: order.item,
    qty: order.qty,
    price: order.unitPrice,
    outcome: "deal",
    now,
  }).catch((err) => console.error("relate failed:", err instanceof Error ? err.message : err));
  return { ok: true, total: order.total };
}
