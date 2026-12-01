"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Toggle } from "@/components/hud/Hud";
import { usePrefs } from "@/components/PrefsProvider";
import { hasPortrait, SellerPortrait } from "@/components/pixel/portraits";
import { CityMapScene } from "@/components/pixel/scenes";
import { formatRupiah } from "@/lib/engine/price-parse";
import { BADGES, loadProgress, readUnlockAll, type Progress } from "@/lib/game/badges";
import { CHEAT_UNLOCKED_EVENT, OPEN_CHEAT_PROMPT_EVENT } from "@/lib/cheats";
import { previousSeller, SELLERS_PUBLIC, type SellerPublic } from "@/lib/sellers/catalog";

const PASSING = ["S", "A", "B", "C"];

export function isUnlocked(seller: SellerPublic, progress: Progress, unlockAll: boolean): boolean {
  if (!seller.available) return false;
  if (unlockAll || seller.level === 1) return true;
  const prev = previousSeller(seller.level);
  const best = prev ? progress[prev.id]?.bestGrade : null;
  return Boolean(best && PASSING.includes(best));
}

export function SellerSelect() {
  const { t, prefs, setPref } = usePrefs();
  const [progress, setProgress] = useState<Progress>({});
  const [unlockAll, setUnlockAll] = useState(false);

  useEffect(() => {
    // localStorage + query string are only readable after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProgress(loadProgress());
    setUnlockAll(readUnlockAll());
    const onCheat = () => setUnlockAll(true);
    window.addEventListener(CHEAT_UNLOCKED_EVENT, onCheat);
    return () => window.removeEventListener(CHEAT_UNLOCKED_EVENT, onCheat);
  }, []);

  // Easter egg for phones (no keyboard to type a cheat): tap the monument 5 times quickly.
  const taps = useRef<number[]>([]);
  function tapMonument() {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 3000), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      window.dispatchEvent(new Event(OPEN_CHEAT_PROMPT_EVENT));
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-10 pt-2">
      <div className="flex items-center justify-between">
        <Link href="/" className="pixel focus-ring text-[0.6rem] text-muted hover:text-cyan">
          ◀ TAWAR DONG!
        </Link>
        <div className="flex gap-1.5">
          <Toggle on={false} onClick={() => setPref("lang", prefs.lang === "id" ? "en" : "id")} label={t("lang")} icon="🌐" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <h1 className="display-slant text-4xl text-kunyit sm:text-5xl">{t("mapTitle")}</h1>
        <Link href="/juragan" className="btn-arcade bg-[var(--navy-700)] text-[var(--text)]">
          💼 {t("juraganEntry")}
        </Link>
      </div>
      <p className="mt-2 text-sm text-[var(--text)]">{t("mapSub")}</p>

      {/* Pixel map with glowing pins */}
      <div className="pixel-box relative mt-5 aspect-[3/2] w-full overflow-hidden">
        <CityMapScene />
        {prefs.crt && <div className="crt-scanlines" />}
        {/* Hidden: the monument in the middle of the map. No label, not in the tab order. */}
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={tapMonument}
          className="absolute h-[18%] w-[10%] -translate-x-1/2 cursor-default"
          style={{ left: "49%", top: "30%" }}
        />
        {SELLERS_PUBLIC.map((s) => {
          const open = isUnlocked(s, progress, unlockAll);
          const pin = (
            <span
              className={`flex flex-col items-center ${open ? "" : "opacity-60 grayscale"}`}
              style={{ filter: open ? "drop-shadow(0 0 6px rgba(63,240,255,0.9))" : undefined }}
            >
              <span className={`flex h-9 w-9 items-center justify-center border-2 text-lg sm:h-11 sm:w-11 sm:text-xl ${open ? "anim-bob border-cyan bg-navy" : "border-muted/50 bg-navy/80"}`}>
                {open ? s.map.icon : "🔒"}
              </span>
              <span className={`pixel mt-1 whitespace-nowrap px-1 text-[0.45rem] sm:text-[0.5rem] ${open ? "bg-cyan text-navy" : "bg-navy text-muted"}`}>
                {s.name}
              </span>
            </span>
          );
          return (
            <div key={s.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.map.x}%`, top: `${s.map.y}%` }}>
              {open ? (
                <Link href={`/play/${s.id}`} className="focus-ring block" aria-label={`${t("play")}: ${s.name}`}>
                  {pin}
                </Link>
              ) : (
                <span aria-label={`${s.name}: ${t("locked")}`}>{pin}</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Seller cards */}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {SELLERS_PUBLIC.map((s) => {
          const open = isUnlocked(s, progress, unlockAll);
          const prog = progress[s.id];
          const prev = previousSeller(s.level);
          const item = prefs.lang === "id" ? s.item.name : s.item.nameEn;
          return (
            <li key={s.id} className={`pixel-box flex flex-col gap-3 p-4 ${open ? "" : "opacity-70"}`}>
              <div className="flex items-start gap-3">
                <div className={`shrink-0 border-2 border-navy bg-[var(--navy-700)] ${open ? "" : "grayscale"}`}>
                  {hasPortrait(s.id) ? (
                    <SellerPortrait sellerId={s.id} expression="happy" size={56} />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center text-3xl" aria-hidden>
                      {s.avatarEmoji}
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="pixel text-[0.5rem] text-cyan">
                    LV {s.level}
                    {s.level === 5 ? " · BOSS" : ""}
                  </div>
                  <div className="display-slant text-lg leading-tight">{s.name}</div>
                  <div className="text-xs text-muted">{s.location}</div>
                  <div className="mt-1 text-xs text-kunyit" aria-label={`${t("difficulty")}: ${s.difficulty}/5`}>
                    {"★".repeat(s.difficulty)}
                    <span className="text-muted/50">{"★".repeat(5 - s.difficulty)}</span>
                  </div>
                </div>
                {prog?.bestGrade && (
                  <div className="display-slant border-2 border-kunyit px-2 text-2xl text-kunyit" title={t("bestGrade")}>
                    {prog.bestGrade}
                  </div>
                )}
              </div>
              <div className="text-sm">
                <span aria-hidden>{s.item.emoji}</span> {item} · <span className="pixel text-[0.6rem]">{formatRupiah(s.openingPrice)}</span>
              </div>
              <p className="text-sm text-[var(--text)]">{s.teaser[prefs.lang]}</p>
              {prog?.badges?.length ? (
                <div className="flex flex-wrap gap-1 text-lg" aria-label="Badges">
                  {prog.badges.map((b) => (
                    <span key={b} title={BADGES[b].name}>
                      {BADGES[b].emoji}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="mt-auto">
                {open ? (
                  <Link href={`/play/${s.id}`} className="btn-arcade block bg-kunyit text-center text-navy">
                    ▶ {t("play")}
                  </Link>
                ) : (
                  <p className="pixel border-2 border-dashed border-muted/40 px-3 py-2 text-center text-[0.5rem] text-muted">
                    🔒 {s.available ? t("lockedHint", { name: prev?.name ?? "" }) : t("comingSoon")}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
