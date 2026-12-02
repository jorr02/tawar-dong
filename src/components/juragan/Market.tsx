"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import { formatRupiah } from "@/lib/engine/price-parse";
import { JURAGAN } from "@/lib/juragan/config";
import {
  GOAL_ITEM,
  ITEMS,
  PLACES,
  buybackPrice,
  quickSellValue,
  unitPrice,
  usageKey,
  type ItemId,
  type Place,
  type TradeSide,
} from "@/lib/juragan/market";
import type { Leaderboard } from "@/lib/juragan/leaderboard";
import { EMPTY_RELATION, LEVELS, levelIndex, nextLevelAt, stockBonus, type Relation } from "@/lib/juragan/relations";
import { MAX_OPEN_ORDERS, openOrders, type OrderView } from "@/lib/juragan/orders";
import type { JuraganState, OrderError, OrderResult, TradeError, TradeResult } from "@/lib/juragan/store";
import type { StringKey } from "@/lib/i18n";
import { sfx } from "@/lib/sfx";

type Tab = "pasar" | "pembeli" | "pesanan" | "gudang" | "papan";

const ERROR_KEYS: Record<TradeError, StringKey> = {
  no_energy: "tradeNoEnergy",
  no_cash: "tradeNoCash",
  limit: "tradeLimit",
  no_stock: "tradeNoStock",
  no_state: "error",
  bad_input: "error",
  not_traded_here: "error",
};

function newKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function Market({
  state,
  energy,
  onState,
  board,
}: {
  state: JuraganState;
  energy: number;
  onState: (s: JuraganState) => void;
  board: Leaderboard | null;
}) {
  const { t, prefs } = usePrefs();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("pasar");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; good: boolean } | null>(null);
  const owned = (item: ItemId) => state.inventory.find((i) => i.item === item)?.qty ?? 0;
  const rel = (place: Place) => state.relations[place.id] ?? EMPTY_RELATION;
  const left = (place: Place, item: ItemId, side: TradeSide) => {
    const listing = place.listings.find((l) => l.item === item)!;
    const bonus = stockBonus(rel(place).points, item); // langganan: extra stock / demand
    return Math.max(0, listing.perDay + bonus - (state.usage[usageKey(place.id, item, side)] ?? 0));
  };
  const name = (item: ItemId) => ITEMS[item].name[prefs.lang];

  async function doTrade(place: Place, item: ItemId, qty: number, side: TradeSide) {
    setBusy(true);
    setToast(null);
    try {
      const r = await fetch("/api/juragan/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: newKey(), place: place.id, item, qty, side }),
      });
      const data = (await r.json().catch(() => ({}))) as { result?: TradeResult; state?: JuraganState | null };
      if (data.state) onState(data.state);
      const res = data.result;
      if (!res) {
        setToast({ text: t("error"), good: false });
      } else if (res.ok) {
        sfx.coin();
        const sign = side === "buy" ? "−" : "+";
        setToast({
          text: t(side === "buy" ? "tradeBought" : "tradeSold", { qty, item: name(item), total: `${sign}${formatRupiah(res.total)}` }),
          good: true,
        });
      } else {
        setToast({ text: t(ERROR_KEYS[res.error] ?? "error"), good: false });
      }
    } catch {
      setToast({ text: t("error"), good: false });
    } finally {
      setBusy(false);
    }
  }

  async function doOrder(action: "accept" | "deliver", order: OrderView) {
    setBusy(true);
    setToast(null);
    try {
      const r = await fetch("/api/juragan/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id: order.id }),
      });
      const data = (await r.json().catch(() => ({}))) as { result?: OrderResult; state?: JuraganState | null };
      if (data.state) onState(data.state);
      const res = data.result;
      if (res?.ok) {
        if (action === "deliver") sfx.coin();
        setToast({
          text: action === "accept" ? t("orderAccepted") : t("orderDelivered", { total: `+${formatRupiah(res.total)}` }),
          good: true,
        });
      } else {
        setToast({ text: t(res ? (ORDER_ERRORS[res.error] ?? "error") : "error"), good: false });
      }
    } catch {
      setToast({ text: t("error"), good: false });
    } finally {
      setBusy(false);
    }
  }

  const sellers = PLACES.filter((p) => p.kind === "seller");
  const buyers = PLACES.filter((p) => p.kind === "buyer");
  const noEnergy = energy < JURAGAN.energyCost.quickTrade;
  const noHaggleEnergy = energy < JURAGAN.energyCost.haggle;
  const haggle = (place: Place, item: ItemId, qty: number, side: TradeSide) =>
    router.push(`/juragan/tawar?place=${place.id}&item=${item}&side=${side}&qty=${qty}`);

  return (
    <section className="space-y-3">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="tablist">
        {(
          [
            ["pasar", `🏪 ${t("tabMarket")}`],
            ["pembeli", `🤝 ${t("tabBuyers")}`],
            ["pesanan", `📋 ${t("tabOrders")} (${openOrders(state.orders)}/${MAX_OPEN_ORDERS})`],
            ["gudang", `📦 ${t("tabGudang")} (${state.inventory.reduce((s, i) => s + i.qty, 0)})`],
            ["papan", `🏆 ${t("tabBoard")}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`pixel focus-ring border-2 px-1 py-2 text-[0.5rem] ${tab === id ? "border-kunyit bg-kunyit text-navy" : "border-muted/40 bg-navy/80 text-[var(--text)]"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {toast && (
        <p role="status" className={`pixel-box px-3 py-2 text-sm ${toast.good ? "text-[var(--neon-green)]" : "text-kunyit"}`}>
          {toast.good ? "✓" : "⚠"} {toast.text}
        </p>
      )}
      {noEnergy && <p className="pixel-box px-3 py-2 text-sm text-kunyit">⚡ {t("tradeNoEnergy")}</p>}

      {(tab === "pasar" || tab === "pembeli") && <p className="text-xs text-muted">🤝 {t("relHow")}</p>}
      {tab === "pasar" &&
        sellers.map((place) => (
          <PlaceCard key={place.id} place={place} relation={rel(place)}>
            {place.listings.map(({ item }) => {
              const price = unitPrice(state.day, place, item)!;
              const stock = left(place, item, "buy");
              const max = Math.min(stock, Math.floor(state.cash / price), 100);
              return (
                <TradeRow
                  key={item}
                  item={item}
                  goal={item === GOAL_ITEM}
                  price={price}
                  info={stock > 0 ? t("tradeStock", { n: stock }) : t("tradeSoldOut")}
                  max={max}
                  disabled={busy || noEnergy}
                  action={(qty) => t("tradeBuy", { total: formatRupiah(price * qty) })}
                  onTrade={(qty) => doTrade(place, item, qty, "buy")}
                  haggleDisabled={busy || noHaggleEnergy}
                  onHaggle={(qty) => haggle(place, item, qty, "buy")}
                />
              );
            })}
          </PlaceCard>
        ))}

      {tab === "pembeli" && (
        <>
          <p className="text-sm text-muted">{t("buyersHint")}</p>
          {buyers.map((place) => (
            <PlaceCard key={place.id} place={place} relation={rel(place)}>
              {place.listings.map(({ item }) => {
                const price = unitPrice(state.day, place, item)!;
                const demand = left(place, item, "sell");
                const have = owned(item);
                return (
                  <TradeRow
                    key={item}
                    item={item}
                    price={price}
                    info={`${demand > 0 ? t("tradeWants", { n: demand }) : t("tradeWantsNone")} · ${t("tradeYouHave", { n: have })}`}
                    max={Math.min(demand, have, 100)}
                    disabled={busy || noEnergy}
                    action={(qty) => t("tradeSell", { total: formatRupiah(price * qty) })}
                    onTrade={(qty) => doTrade(place, item, qty, "sell")}
                    haggleDisabled={busy || noHaggleEnergy}
                    onHaggle={(qty) => haggle(place, item, qty, "sell")}
                  />
                );
              })}
            </PlaceCard>
          ))}
        </>
      )}

      {tab === "gudang" &&
        (state.inventory.length === 0 ? (
          <p className="pixel-box p-4 text-sm text-muted">{t("gudangEmpty")}</p>
        ) : (
          state.inventory.map(({ item, qty, costTotal }) => {
            // Dump it back to the seller who pays the most for it today ("lempar").
            const best = sellers
              .filter((p) => p.listings.some((l) => l.item === item))
              .map((p) => ({ place: p, price: buybackPrice(state.day, p, item)! }))
              .sort((a, b) => b.price - a.price)[0];
            const buyer = buyers
              .filter((p) => p.listings.some((l) => l.item === item) && left(p, item, "sell") > 0)
              .map((p) => ({ place: p, price: unitPrice(state.day, p, item)! }))
              .sort((a, b) => b.price - a.price)[0];
            return (
              <div key={item} className="pixel-box space-y-2 p-3">
                <TradeRow
                  item={item}
                  price={quickSellValue(state.day, item)}
                  info={`${t("gudangQty", { n: qty })} · ${t("gudangAvg", { price: formatRupiah(Math.round(costTotal / qty)) })}`}
                  max={best ? Math.min(qty, 100) : 0}
                  disabled={busy || noEnergy || !best}
                  action={(n) => t("gudangDump", { name: best?.place.name ?? "", total: formatRupiah((best?.price ?? 0) * n) })}
                  onTrade={(n) => best && doTrade(best.place, item, n, "sell")}
                />
                {buyer && (
                  <p className="text-xs text-[var(--neon-green)]">
                    💡 {t("gudangTip", { name: buyer.place.name, price: formatRupiah(buyer.price) })}
                  </p>
                )}
              </div>
            );
          })
        ))}
      {tab === "papan" && <Board board={board} />}
      {tab === "pesanan" && (
        <Orders
          state={state}
          busy={busy}
          noEnergy={noEnergy}
          onAction={(action, order) => doOrder(action, order)}
        />
      )}
    </section>
  );
}

const ORDER_ERRORS: Record<OrderError, StringKey> = {
  ...ERROR_KEYS,
  not_found: "orderGone",
  not_offered: "orderGone",
  too_many: "orderTooMany",
  not_accepted: "orderGone",
  late: "orderLate",
  done: "orderDone",
};

function timeLeft(dueAt: string, now: number, t: ReturnType<typeof usePrefs>["t"]): string {
  const mins = Math.max(0, Math.floor((Date.parse(dueAt) - now) / 60_000));
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  return days > 0 ? t("orderLeftDays", { d: days, h: hours }) : t("orderLeftHours", { h: hours, m: mins % 60 });
}

function Orders({
  state,
  busy,
  noEnergy,
  onAction,
}: {
  state: JuraganState;
  busy: boolean;
  noEnergy: boolean;
  onAction: (action: "accept" | "deliver", order: OrderView) => void;
}) {
  const { t, prefs } = usePrefs();
  const [now] = useState(() => Date.now());
  const full = openOrders(state.orders) >= MAX_OPEN_ORDERS;
  if (state.orders.length === 0) return <p className="pixel-box p-4 text-sm text-muted">{t("ordersEmpty")}</p>;
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">📋 {t("ordersHow", { n: MAX_OPEN_ORDERS })}</p>
      {state.orders.map((o) => {
        const place = PLACES.find((p) => p.id === o.place)!;
        const have = state.inventory.find((i) => i.item === o.item)?.qty ?? 0;
        const item = ITEMS[o.item];
        const done = o.status === "delivered" || o.status === "missed";
        return (
          <div key={o.id} className={`pixel-box space-y-2 p-3 ${done ? "opacity-60" : ""}`}>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-navy bg-[var(--navy-700)]">
                <SellerPortrait sellerId={place.portrait ?? place.id} expression="happy" size={36} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold leading-tight">
                  {place.name} <span className="pixel ml-1 text-[0.45rem] text-cyan">{t(`orderTier_${o.tier}` as StringKey)}</span>
                </div>
                <div className="text-sm">
                  <span aria-hidden>{item.emoji}</span> {o.qty} × {item.name[prefs.lang]} @ {formatRupiah(o.unitPrice)}
                </div>
              </div>
              <div className="pixel money-glow shrink-0 text-[0.6rem]">{formatRupiah(o.total)}</div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className={o.status === "missed" ? "text-[var(--danger)]" : "text-muted"}>
                {o.status === "delivered"
                  ? `✓ ${t("orderStatusDelivered")}`
                  : o.status === "missed"
                    ? `✗ ${t("orderStatusMissed")}`
                    : `⏳ ${timeLeft(o.dueAt, now, t)} · ${t("tradeYouHave", { n: have })}`}
              </span>
              {o.status === "offered" && (
                <button
                  type="button"
                  disabled={busy || full}
                  title={full ? t("orderTooMany") : undefined}
                  onClick={() => onAction("accept", o)}
                  className="btn-arcade bg-cyan px-2 py-2 text-[0.55rem] text-navy"
                >
                  ✍ {t("orderAccept")}
                </button>
              )}
              {o.status === "accepted" && (
                <button
                  type="button"
                  disabled={busy || noEnergy || have < o.qty}
                  onClick={() => onAction("deliver", o)}
                  className="btn-arcade bg-[var(--neon-green)] px-2 py-2 text-[0.55rem] text-navy"
                >
                  🚚 {t("orderDeliver")} <span className="opacity-70">⚡{JURAGAN.energyCost.quickTrade}</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Board({ board }: { board: Leaderboard | null }) {
  const { t } = usePrefs();
  if (!board) return <p className="anim-blink text-muted">{t("loadingTitle")}</p>;
  const row = (e: Leaderboard["top"][number]) => (
    <li
      key={`${e.rank}-${e.name}-${e.you}`}
      className={`flex items-center gap-3 px-3 py-2 ${e.you ? "bg-kunyit/15 text-kunyit" : ""}`}
    >
      <span className={`pixel w-8 shrink-0 text-[0.6rem] ${e.rank <= 3 ? "text-kunyit" : "text-muted"}`}>
        {e.rank === 1 ? "🥇" : e.rank === 2 ? "🥈" : e.rank === 3 ? "🥉" : `#${e.rank}`}
      </span>
      <span className="min-w-0 flex-1 truncate font-bold">
        {e.name}
        {e.you && <span className="pixel ml-2 text-[0.45rem]">({t("boardYou")})</span>}
        {e.motor && <span className="ml-1" title={t("boardMotor")}>🛵</span>}
      </span>
      <span className="pixel money-glow text-[0.55rem]">{formatRupiah(e.netWorth)}</span>
    </li>
  );
  return (
    <div className="space-y-3">
      {board.motorClub.length > 0 && (
        <div className="pixel-box p-3" style={{ borderColor: "var(--neon-green)" }}>
          <div className="pixel text-[0.5rem] text-[var(--neon-green)]">🛵 {t("boardMotorClub")}</div>
          <ol className="mt-2 flex flex-wrap gap-2 text-sm">
            {board.motorClub.map((m, i) => (
              <li key={`${m.name}-${m.reachedAt}`} className={`border-2 px-2 py-0.5 ${m.you ? "border-kunyit text-kunyit" : "border-[var(--neon-green)]/50"}`}>
                {i + 1}. {m.name}
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="pixel-box">
        <div className="flex items-center justify-between px-3 pt-3">
          <div className="pixel text-[0.5rem] text-muted">{t("boardTitle")}</div>
          <div className="pixel text-[0.45rem] text-muted">{t("boardPlayers", { n: board.players })}</div>
        </div>
        {board.top.length === 0 ? (
          <p className="p-3 text-sm text-muted">{t("boardEmpty")}</p>
        ) : (
          <ol className="mt-2 divide-y divide-white/10">{board.top.map(row)}</ol>
        )}
        {board.me && <ol className="border-t-2 border-dashed border-muted/40">{row(board.me)}</ol>}
      </div>
      {!board.top.some((e) => e.you) && !board.me && <p className="text-xs text-muted">{t("boardNotYet")}</p>}
      <p className="text-xs text-muted">{t("boardHow")}</p>
    </div>
  );
}

function PlaceCard({ place, relation, children }: { place: Place; relation: Relation; children: React.ReactNode }) {
  const { t, prefs } = usePrefs();
  const i = levelIndex(relation.points);
  const level = LEVELS[i];
  const next = nextLevelAt(relation.points);
  return (
    <div className="pixel-box p-3">
      <div className="mb-2 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center border-2 border-navy bg-[var(--navy-700)] text-2xl">
          {place.portrait ? <SellerPortrait sellerId={place.portrait} expression="happy" size={36} /> : <span aria-hidden>{place.emoji}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <div className="display-slant leading-tight">{place.name}</div>
          <div className="text-xs text-muted">{place.location}</div>
        </div>
        <div className="shrink-0 text-right" title={t("relHow")}>
          <div className={`pixel text-[0.5rem] ${i > 0 ? "text-kunyit" : "text-muted"}`}>
            {level.emoji} {level.name[prefs.lang]}
          </div>
          <div className="pixel mt-1 text-[0.45rem] text-muted">{next === null ? t("relMax") : `${relation.points}/${next}`}</div>
          {i > 0 && <div className="mt-0.5 text-[0.6rem] text-[var(--neon-green)]">{t("relPerks", { pct: i * 2, n: i })}</div>}
        </div>
      </div>
      <div className="divide-y divide-white/10">{children}</div>
    </div>
  );
}

function TradeRow({
  item,
  price,
  info,
  max,
  disabled,
  goal,
  action,
  onTrade,
  onHaggle,
  haggleDisabled,
}: {
  item: ItemId;
  price: number;
  info: string;
  max: number;
  disabled: boolean;
  goal?: boolean;
  action: (qty: number) => string;
  onTrade: (qty: number) => void;
  /** Open a haggle for this row instead of the posted price (⚡3). */
  onHaggle?: (qty: number) => void;
  haggleDisabled?: boolean;
}) {
  const { t, prefs } = usePrefs();
  const [qty, setQty] = useState(1);
  const n = Math.max(1, Math.min(qty, Math.max(max, 1)));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
      <div className="min-w-0 flex-1">
        <div className="font-bold">
          <span aria-hidden>{ITEMS[item].emoji}</span> {ITEMS[item].name[prefs.lang]}
          {goal && <span className="pixel ml-2 bg-[var(--neon-green)] px-1 text-[0.45rem] text-navy">🎯 {t("juraganGoal")}</span>}
        </div>
        <div className="text-xs text-muted">
          <span className="pixel money-glow text-[0.55rem]">{formatRupiah(price)}</span> · {info}
        </div>
      </div>
      <div className="flex items-stretch gap-2">
        {max > 1 && (
          <div className="flex items-stretch border-2 border-kunyit bg-navy/90">
            <button type="button" className="focus-ring px-2 font-bold text-kunyit" onClick={() => setQty(Math.max(1, n - 1))} aria-label="−">
              −
            </button>
            <span className="pixel flex min-w-[1.75rem] items-center justify-center text-[0.6rem]">{n}</span>
            <button type="button" className="focus-ring px-2 font-bold text-kunyit" onClick={() => setQty(Math.min(max, n + 1))} aria-label="+">
              +
            </button>
          </div>
        )}
        <button
          type="button"
          disabled={disabled || max < 1}
          onClick={() => onTrade(n)}
          className="btn-arcade bg-kunyit px-2 py-2 text-[0.55rem] text-navy"
        >
          {action(n)} <span className="opacity-70">⚡{JURAGAN.energyCost.quickTrade}</span>
        </button>
        {onHaggle && (
          <button
            type="button"
            disabled={haggleDisabled || max < 1}
            onClick={() => onHaggle(n)}
            className="btn-arcade bg-magenta px-2 py-2 text-[0.55rem] text-navy"
          >
            🤝 {t("haggleBtn")} <span className="opacity-70">⚡{JURAGAN.energyCost.haggle}</span>
          </button>
        )}
      </div>
    </div>
  );
}
