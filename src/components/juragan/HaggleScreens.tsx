"use client";

import Link from "next/link";
import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import type { JuraganHaggle } from "@/components/game/Game";
import { formatRupiah } from "@/lib/engine/price-parse";
import type { Honorific } from "@/lib/game/types";
import { JURAGAN } from "@/lib/juragan/config";
import { ITEMS } from "@/lib/juragan/market";
import type { JuraganState, TradeError, TradeResult } from "@/lib/juragan/store";
import type { StringKey } from "@/lib/i18n";
import type { SellerPublic } from "@/lib/sellers/catalog";

const SETTLE_ERRORS: Record<TradeError, StringKey> = {
  no_energy: "tradeNoEnergy",
  no_cash: "tradeNoCash",
  limit: "tradeLimit",
  no_stock: "tradeNoStock",
  no_state: "error",
  bad_input: "error",
  not_traded_here: "error",
};

function Header({ seller }: { seller: SellerPublic }) {
  return (
    <div className="flex items-center gap-3">
      <div className="border-4 border-navy bg-[var(--navy-700)] shadow-[4px_4px_0_var(--navy-900)]">
        <SellerPortrait sellerId={seller.id} expression="happy" size={64} />
      </div>
      <div>
        <div className="display-slant text-2xl leading-none">{seller.name}</div>
        <div className="pixel mt-1 text-[0.5rem] text-muted">{seller.location}</div>
      </div>
    </div>
  );
}

/** Before a Juragan haggle: what's on the table, what it costs, and a name to be called. */
export function HaggleIntro({
  seller,
  haggle,
  honorific,
  onHonorific,
  onStart,
  starting,
}: {
  seller: SellerPublic;
  haggle: JuraganHaggle;
  honorific: Honorific;
  onHonorific: (h: Honorific) => void;
  onStart: () => void;
  starting: boolean;
}) {
  const { t, prefs } = usePrefs();
  const item = ITEMS[haggle.item];
  const buy = haggle.side === "buy";
  return (
    <div className="relative z-10 mx-auto w-full max-w-md px-4 py-8">
      <div className="pixel-box space-y-4 p-5">
        <Header seller={seller} />
        <p className="text-lg font-bold">
          <span aria-hidden>{item.emoji}</span>{" "}
          {t(buy ? "haggleBuyLine" : "haggleSellLine", { qty: haggle.qty, item: item.name[prefs.lang] })}
        </p>
        <p className="text-sm">
          {t("haggleMarket")} <span className="pixel money-glow text-[0.6rem]">{formatRupiah(haggle.marketPrice)}</span>
          {haggle.qty > 1 && <span className="text-muted"> /pcs</span>}
        </p>
        <p className="text-sm text-[var(--text)]">{t(buy ? "haggleHowBuy" : "haggleHowSell")}</p>
        <label className="block text-sm">
          <span className="pixel text-[0.5rem] text-muted">{t("haggleCallMe")}</span>
          <input
            value={honorific}
            maxLength={16}
            onChange={(e) => onHonorific(e.target.value.replace(/[^\p{L}\p{N} .'-]/gu, "").slice(0, 16))}
            className="focus-ring mt-1 block w-full border-2 border-cyan bg-navy px-2 py-1.5 text-[var(--text)]"
          />
        </label>
        <button type="button" onClick={onStart} disabled={starting} className="btn-arcade w-full bg-kunyit text-navy">
          🤝 {t("haggleStart")} <span className="opacity-70">⚡{JURAGAN.energyCost.haggle}</span>
        </button>
        <p className="text-xs text-muted">{t("haggleCost", { n: JURAGAN.energyCost.haggle })}</p>
      </div>
    </div>
  );
}

/** After a Juragan haggle: what moved in and out of the wallet, compared with the market price. */
export function HaggleResult({
  seller,
  haggle,
  end,
}: {
  seller: SellerPublic;
  haggle: JuraganHaggle;
  end: { trade: TradeResult | null; state: JuraganState | null; finalPrice: number | null } | null;
}) {
  const { t, prefs } = usePrefs();
  const item = ITEMS[haggle.item];
  const buy = haggle.side === "buy";
  const trade = end?.trade ?? null;
  const ok = trade?.ok === true;
  // Positive = better for the player than the posted price.
  const gain = ok ? (buy ? haggle.marketPrice - trade.unitPrice : trade.unitPrice - haggle.marketPrice) * haggle.qty : 0;
  return (
    <div className="relative z-10 mx-auto w-full max-w-md px-4 py-8">
      <div className="pixel-box space-y-4 p-5">
        <Header seller={seller} />
        {ok ? (
          <>
            <p className="display-slant text-3xl text-[var(--neon-green)]">DEAL!</p>
            <p className="font-bold">
              <span aria-hidden>{item.emoji}</span>{" "}
              {t(buy ? "haggleDealBuy" : "haggleDealSell", {
                qty: haggle.qty,
                item: item.name[prefs.lang],
                price: formatRupiah(trade.unitPrice),
              })}
            </p>
            <p className="pixel money-glow text-sm">
              {buy ? "−" : "+"}
              {formatRupiah(trade.total)}
            </p>
            {gain !== 0 && (
              <p className={`text-sm ${gain > 0 ? "text-[var(--neon-green)]" : "text-kunyit"}`}>
                {gain > 0 ? "📈 " : "📉 "}
                {t(gain > 0 ? "haggleVsMarket" : "haggleWorse", { amount: formatRupiah(Math.abs(gain)) })}
              </p>
            )}
          </>
        ) : trade && !trade.ok ? (
          <p className="text-kunyit">⚠ {t("haggleSettleFailed", { reason: t(SETTLE_ERRORS[trade.error] ?? "error") })}</p>
        ) : (
          <p className="text-[var(--text)]">🚶 {t("haggleNoDeal")}</p>
        )}
        {end?.state && (
          <p className="text-sm text-muted">
            {t("wallet")}: <span className="pixel money-glow text-[0.6rem]">{formatRupiah(end.state.cash)}</span>
          </p>
        )}
        <Link href="/juragan" className="btn-arcade block bg-kunyit text-center text-navy">
          ◀ {t("haggleBack")}
        </Link>
      </div>
    </div>
  );
}
