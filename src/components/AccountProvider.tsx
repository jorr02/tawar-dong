"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { BadgeId } from "@/lib/engine/scoring";
import {
  loadProgress,
  mergeProgress,
  readUnlockAll,
  saveResult,
  setUnlockAll,
  storeProgress,
  type Progress,
} from "@/lib/game/badges";

// One account for the whole game. Story mode works as a guest (progress on this browser);
// signing in saves it to the account and brings it to every device. Mode Juragan needs it.

export type AccountStatus = "loading" | "off" | "guest" | "signed_in";

type Ctx = {
  status: AccountStatus;
  name: string | null;
  progress: Progress;
  unlockAll: boolean;
  recordResult: (sellerId: string, grade: string | null, badges: BadgeId[]) => void;
  unlockEverything: () => void;
};

const AccountContext = createContext<Ctx | null>(null);

type AccountResponse = {
  configured?: boolean;
  signedIn?: boolean;
  account?: { name: string; progress: Progress; unlockAll: boolean };
};

async function call(body?: object): Promise<AccountResponse | null> {
  try {
    const r = await fetch("/api/account", body ? {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    } : { cache: "no-store" });
    return r.ok ? ((await r.json()) as AccountResponse) : null;
  } catch {
    return null;
  }
}

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [name, setName] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress>({});
  const [unlockAll, setUnlock] = useState(false);
  const signedIn = useRef(false);

  useEffect(() => {
    let cancelled = false;
    // Local progress first (it's what a guest has), then the account's, merged both ways.
    const local = loadProgress();
    const localUnlock = readUnlockAll();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage
    setProgress(local);
    setUnlock(localUnlock);
    void (async () => {
      let data = await call();
      if (data?.signedIn && (Object.keys(local).length > 0 || localUnlock)) {
        data = (await call({ progress: local, unlockAll: localUnlock })) ?? data;
      }
      if (cancelled) return;
      if (!data) return setStatus("guest");
      if (data.configured === false) return setStatus("off");
      if (!data.signedIn || !data.account) return setStatus("guest");
      signedIn.current = true;
      const merged = mergeProgress(loadProgress(), data.account.progress);
      storeProgress(merged);
      const unlock = data.account.unlockAll || readUnlockAll();
      if (unlock) setUnlockAll(true);
      setProgress(merged);
      setUnlock(unlock);
      setName(data.account.name);
      setStatus("signed_in");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const recordResult = useCallback((sellerId: string, grade: string | null, badges: BadgeId[]) => {
    const entry = saveResult(sellerId, grade, badges);
    setProgress((p) => ({ ...p, [sellerId]: entry }));
    if (signedIn.current) void call({ progress: { [sellerId]: entry } });
  }, []);

  const unlockEverything = useCallback(() => {
    setUnlockAll(true);
    setUnlock(true);
    if (signedIn.current) void call({ unlockAll: true });
  }, []);

  const value = useMemo(
    () => ({ status, name, progress, unlockAll, recordResult, unlockEverything }),
    [status, name, progress, unlockAll, recordResult, unlockEverything],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): Ctx {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error("useAccount must be used inside AccountProvider");
  return ctx;
}
