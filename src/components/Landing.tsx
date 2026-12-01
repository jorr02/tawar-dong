"use client";

import Link from "next/link";
import { AccountButton } from "@/components/AccountButton";
import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import { TanahAbangScene } from "@/components/pixel/TanahAbangScene";
import { Toggle } from "@/components/hud/Hud";

const OJEK_TIPS = ["tipsLoading1", "tipsLoading2", "tipsLoading3"] as const;

export function Landing() {
  const { t, prefs, setPref } = usePrefs();

  const steps = [t("howStep1"), t("howStep2"), t("howStep3"), t("howStep4")];

  return (
    <main className="flex flex-1 flex-col">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0" aria-hidden>
          <TanahAbangScene clockMinutes={17 * 60 + 20} />
          {prefs.crt && <div className="crt-scanlines" />}
          <div className="absolute inset-0 bg-gradient-to-b from-[rgba(11,8,32,0.2)] to-[rgba(11,8,32,0.9)]" />
        </div>

        <div className="relative z-10 flex justify-end gap-1.5 px-3 pt-2">
          <AccountButton />
          <Toggle on={prefs.crt} onClick={() => setPref("crt", !prefs.crt)} label={t("crt")} icon="📺" />
          <Toggle on={false} onClick={() => setPref("lang", prefs.lang === "id" ? "en" : "id")} label={t("lang")} icon="🌐" />
        </div>

        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-4 pb-16 pt-12 text-center">
          <div className="anim-bob mb-4 border-4 border-navy bg-[var(--navy-700)] shadow-[6px_6px_0_var(--navy-900)]">
            <SellerPortrait sellerId="bu-siti" expression="happy" size={96} />
          </div>
          <h1 className={`display-slant text-6xl text-kunyit sm:text-8xl ${prefs.crt ? "crt-glow" : ""}`}>TAWAR DONG!</h1>
          <p className="mt-5 max-w-xl text-lg font-semibold text-[var(--text)]">{t("tagline")}</p>
          <Link
            href="/map"
            className="btn-arcade mt-8 bg-kunyit px-8 py-4 text-base text-navy"
            style={{ fontFamily: "var(--font-display)" }}
          >
            ▶ {t("playNow")}
          </Link>
          <Link href="/juragan" className="btn-arcade mt-3 bg-[var(--navy-700)] px-6 py-3 text-[var(--text)]">
            💼 {t("juraganEntry")}
          </Link>
          <p className="pixel mt-4 text-[0.5rem] text-muted">{t("phaseNote")}</p>
        </div>

        {/* Pixel ojek driving by, with rotating tips */}
        <div className="relative z-10 h-12 overflow-hidden border-t-2 border-navy bg-navy/80" aria-hidden>
          <div className="pixel absolute inset-x-0 top-1 text-center text-[0.5rem] text-muted">{t(OJEK_TIPS[0])}</div>
          <div className="absolute bottom-1 text-2xl" style={{ animation: "ojek 9s linear infinite" }}>
            <span className="inline-block -scale-x-100">🛵💨</span>
          </div>
        </div>
      </section>

      {/* How it works, in plain words (the technical version lives in the README). */}
      <section className="bg-navy px-4 py-14">
        <div className="mx-auto max-w-3xl">
          <h2 className="display-slant text-3xl text-cyan">{t("howItWorks")}</h2>
          <p className="mt-3 text-xl font-bold text-kunyit">{t("howLead")}</p>
          <p className="mt-3 leading-relaxed text-[var(--text)]">{t("howBody")}</p>

          <ol className="mt-8 grid gap-3 sm:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s} className="pixel-box relative p-3 text-sm">
                <span className="pixel mb-2 block text-[0.6rem] text-magenta">0{i + 1}</span>
                {s}
                {i < steps.length - 1 && (
                  <span className="pixel absolute -right-3 top-1/2 hidden -translate-y-1/2 text-cyan sm:block" aria-hidden>
                    ▶
                  </span>
                )}
              </li>
            ))}
          </ol>

          <div className="pixel-box mt-8 flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex shrink-0 justify-center gap-2 text-4xl" aria-hidden>
              <span>🎭</span>
              <span className="pixel self-center text-base text-cyan">+</span>
              <span>📋</span>
            </div>
            <div>
              <p className="font-bold text-kunyit">{t("howAnalogyTitle")}</p>
              <p className="mt-1 leading-relaxed text-[var(--text)]">{t("howAnalogy")}</p>
            </div>
          </div>
          <p className="mt-6 text-center text-sm text-muted">{t("howTry")}</p>
        </div>
      </section>
    </main>
  );
}
