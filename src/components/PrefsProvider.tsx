"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { dict, type Lang, type StringKey } from "@/lib/i18n";
import { setSoundEnabled } from "@/lib/sfx";

export type Prefs = {
  lang: Lang;
  sound: boolean; // off by default
  crt: boolean;
  dev: boolean; // "Under the hood" panel
};

const DEFAULTS: Prefs = { lang: "id", sound: false, crt: true, dev: false };
const STORAGE_KEY = "tawar-dong:prefs";

type Ctx = {
  prefs: Prefs;
  setPref: <K extends keyof Prefs>(key: K, value: Prefs[K]) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
};

const PrefsContext = createContext<Ctx | null>(null);

function load(): Prefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);

  // Read stored prefs after hydration so server and client render the same first frame.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    setPrefs(load());
  }, []);

  useEffect(() => {
    setSoundEnabled(prefs.sound);
    document.documentElement.lang = prefs.lang;
  }, [prefs.sound, prefs.lang]);

  const setPref = useCallback(<K extends keyof Prefs>(key: K, value: Prefs[K]) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* storage blocked: prefs just won't persist */
      }
      return next;
    });
  }, []);

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      let s: string = dict[prefs.lang][key] ?? dict.id[key];
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    [prefs.lang],
  );

  const value = useMemo(() => ({ prefs, setPref, t }), [prefs, setPref, t]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}
