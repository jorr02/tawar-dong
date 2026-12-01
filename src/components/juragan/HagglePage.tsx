"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useAccount } from "@/components/AccountProvider";
import { Game } from "@/components/game/Game";
import { usePrefs } from "@/components/PrefsProvider";
import { ITEMS, marketDay, placeById, quote, type ItemId } from "@/lib/juragan/market";
import type { SellerPublic } from "@/lib/sellers/catalog";

function stepFor(price: number): number {
  if (price >= 5_000_000) return 50_000;
  if (price >= 1_000_000) return 10_000;
  if (price >= 100_000) return 5_000;
  return 1_000;
}

/** /juragan/tawar?place=bu-siti&item=kaos&side=buy&qty=3 → a haggle with that character. */
export function HagglePage() {
  const { t } = usePrefs();
  const account = useAccount();
  const params = useSearchParams();
  const setup = useMemo(() => {
    const place = placeById(params.get("place") ?? "");
    const item = params.get("item") ?? "";
    const side = params.get("side") === "sell" ? "sell" : "buy";
    const qty = Math.min(100, Math.max(1, Number.parseInt(params.get("qty") ?? "1", 10) || 1));
    if (!place || !(item in ITEMS)) return null;
    if ((side === "buy") !== (place.kind === "seller")) return null;
    const q = quote(marketDay(new Date()), place.id, item as ItemId, side);
    if (!q) return null;
    const it = ITEMS[item as ItemId];
    const seller: SellerPublic = {
      id: place.portrait ?? place.id,
      name: place.name,
      location: place.location,
      locationBanner: place.location.toUpperCase(),
      avatarEmoji: place.emoji,
      level: 0,
      difficulty: 1,
      language: "id",
      item: { name: it.name.id, nameEn: it.name.en, emoji: it.emoji },
      side: side === "sell" ? "buy" : "sell",
      unit: qty > 1 ? { id: "/pcs", en: "/pc" } : undefined,
      openingPrice: q.unitPrice,
      playerBudget: q.unitPrice,
      stepperStep: stepFor(q.unitPrice),
      stepperStartPct: side === "buy" ? 0.85 : 1.1,
      hasClock: false,
      chatStyle: place.id === "kak-rara" ? "dm" : "dialogue",
      teaser: { id: "", en: "" },
      map: { x: 0, y: 0, icon: place.emoji },
      available: true,
    };
    return { seller, haggle: { place: place.id, item: item as ItemId, side, qty, marketPrice: q.unitPrice } as const };
  }, [params]);

  if (!setup) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <p>{t("haggleBad")}</p>
        <Link href="/juragan" className="btn-arcade bg-kunyit text-navy">
          ◀ {t("haggleBack")}
        </Link>
      </main>
    );
  }
  if (account.status === "guest" || account.status === "off") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <p>{t("haggleSignedOut")}</p>
        <Link href="/juragan" className="btn-arcade bg-kunyit text-navy">
          ◀ {t("haggleBack")}
        </Link>
      </main>
    );
  }
  // Key on the setup so a different haggle starts fresh.
  return <Game key={`${setup.haggle.place}-${setup.haggle.item}-${setup.haggle.qty}`} seller={setup.seller} juragan={setup.haggle} />;
}
