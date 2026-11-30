"use client";

import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import { formatRupiah } from "@/lib/engine/price-parse";
import { formatClock } from "@/lib/format";
import type { Honorific } from "@/lib/game/types";
import type { SellerPublic } from "@/lib/sellers/catalog";

export function MissionIntro({
  seller,
  honorific,
  onHonorific,
  onStart,
  starting,
}: {
  seller: SellerPublic;
  honorific: Honorific;
  onHonorific: (h: Honorific) => void;
  onStart: () => void;
  starting: boolean;
}) {
  const { t, prefs } = usePrefs();
  const item = prefs.lang === "id" ? seller.item.name : seller.item.nameEn;
  const buying = seller.side === "buy";
  const unit = seller.unit?.[prefs.lang] ?? "";
  return (
    <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-5 px-4 py-8">
      <div className="anim-slide-in display-slant text-3xl text-kunyit sm:text-4xl">
        {seller.locationBanner}
        {seller.startClockMinutes !== undefined && <span className="text-[var(--text)]"> — {formatClock(seller.startClockMinutes)}</span>}
      </div>

      <div className="pixel-box anim-pop-flat space-y-4 p-5" style={{ animationDelay: "250ms" }}>
        <div className="flex items-center gap-4">
          <div className="border-2 border-navy bg-[var(--navy-700)]">
            <SellerPortrait sellerId={seller.id} expression="happy" size={72} />
          </div>
          <div>
            <div className="pixel text-[0.55rem] text-cyan">{t("mission")} · LV {seller.level}</div>
            <div className="display-slant text-xl">{seller.name}</div>
            <div className="text-sm text-muted">{seller.teaser[prefs.lang]}</div>
          </div>
        </div>

        <div className="border-t-2 border-dashed border-muted/30 pt-3">
          <div className="text-lg font-bold">
            <span aria-hidden>{seller.item.emoji}</span>{" "}
            {buying ? t("missionSell", { item, name: seller.name }) : t("missionBuy", { item })}
          </div>
          {seller.quantityNote && <p className="mt-1 text-sm text-muted">{seller.quantityNote[prefs.lang]}</p>}
          <dl className="mt-2 grid grid-cols-2 gap-2">
            <div>
              <dt className="pixel text-[0.5rem] text-muted">{buying ? t("openingBid") : t("openingPrice")}</dt>
              <dd className="pixel text-sm text-[var(--text)]">
                {formatRupiah(seller.openingPrice)}
                {unit}
              </dd>
            </div>
            <div>
              <dt className="pixel text-[0.5rem] text-muted">{buying ? t("yourMinimum") : t("yourBudget")}</dt>
              <dd className="pixel money-glow text-sm">
                {formatRupiah(seller.playerBudget)}
                {unit}
              </dd>
            </div>
          </dl>
        </div>

        <fieldset>
          <legend className="pixel mb-2 text-[0.5rem] text-muted">{t("callMe")}</legend>
          <div className="flex gap-2">
            {(["Mas", "Mbak", "Kak"] as const).map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onHonorific(h)}
                aria-pressed={honorific === h}
                className={`focus-ring flex-1 border-2 py-1.5 font-bold ${honorific === h ? "border-cyan bg-cyan/15 text-cyan" : "border-muted/40 text-muted"}`}
              >
                {h}
              </button>
            ))}
          </div>
        </fieldset>
      </div>

      <button
        type="button"
        onClick={onStart}
        disabled={starting}
        className="btn-arcade display-slant bg-kunyit py-4 text-lg text-navy"
        style={{ fontFamily: "var(--font-display)", textShadow: "none" }}
      >
        {starting ? "…" : t("startHaggle")}
      </button>
    </div>
  );
}
