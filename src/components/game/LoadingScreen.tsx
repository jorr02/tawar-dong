"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "@/components/PrefsProvider";
import type { StringKey } from "@/lib/i18n";

const TIPS: StringKey[] = ["tipsLoading1", "tipsLoading2", "tipsLoading3", "tipsLoading4", "tipsLoading5", "tipsLoading6", "tipsLoading7"];

/** Pixel ojek driving across the bottom with rotating tips. */
export function LoadingScreen() {
  const { t } = usePrefs();
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const id = window.setInterval(() => setTip((i) => (i + 1) % TIPS.length), 1800);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--navy-900)]" role="status">
      <p className="display-slant text-3xl text-kunyit">{t("loadingTitle")}</p>
      <p className="pixel mt-6 max-w-xs px-4 text-center text-[0.6rem] leading-relaxed text-[var(--text)]">{t(TIPS[tip])}</p>
      <div className="absolute inset-x-0 bottom-10 h-10 overflow-hidden border-b-4 border-[var(--navy-700)]" aria-hidden>
        <div className="absolute bottom-0 text-3xl" style={{ animation: "ojek 2.4s linear infinite" }}>
          <span className="inline-block -scale-x-100">🛵💨</span>
        </div>
      </div>
    </div>
  );
}
