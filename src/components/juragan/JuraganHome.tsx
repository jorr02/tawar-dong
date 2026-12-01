"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AccountButton } from "@/components/AccountButton";
import { Toggle } from "@/components/hud/Hud";
import { usePrefs } from "@/components/PrefsProvider";
import { formatRupiah } from "@/lib/engine/price-parse";
import { JURAGAN } from "@/lib/juragan/config";
import { energyNow } from "@/lib/juragan/energy";
import type { Leaderboard } from "@/lib/juragan/leaderboard";
import type { JuraganState } from "@/lib/juragan/store";
import { Market } from "./Market";

type Loaded =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "not_configured" }
  | { kind: "signed_out" }
  | { kind: "ready"; state: JuraganState };

function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function JuraganHome() {
  const { t, prefs, setPref } = usePrefs();
  const [loaded, setLoaded] = useState<Loaded>({ kind: "loading" });
  const [loginFailed, setLoginFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/juragan/state", { cache: "no-store" });
      const data = (await r.json()) as { configured?: boolean; signedIn?: boolean; state?: JuraganState };
      if (!r.ok) return setLoaded({ kind: "error" });
      if (data.configured === false) return setLoaded({ kind: "not_configured" });
      if (!data.signedIn || !data.state) return setLoaded({ kind: "signed_out" });
      setLoaded({ kind: "ready", state: data.state });
    } catch {
      setLoaded({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    // Read the login result from the URL and load the player's state after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoginFailed(new URLSearchParams(window.location.search).get("login") === "failed");
    void load();
  }, [load]);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-12 pt-2">
      <div className="flex items-center justify-between">
        <Link href="/map" className="pixel focus-ring text-[0.6rem] text-muted hover:text-cyan">
          ◀ {t("backToMap")}
        </Link>
        <div className="flex gap-1.5">
          <AccountButton />
          <Toggle on={false} onClick={() => setPref("lang", prefs.lang === "id" ? "en" : "id")} label={t("lang")} icon="🌐" />
        </div>
      </div>

      <h1 className="display-slant mt-4 text-4xl text-kunyit sm:text-5xl">MODE JURAGAN</h1>
      <p className="mt-2 text-[var(--text)]">{t("juraganTagline")}</p>
      <p className="pixel mt-1 text-[0.5rem] text-cyan">BETA</p>

      {loginFailed && <p className="pixel-box mt-4 px-3 py-2 text-sm text-kunyit">⚠ {t("juraganLoginFailed")}</p>}

      <div className="mt-6">
        {loaded.kind === "loading" && <p className="anim-blink text-muted">{t("loadingTitle")}</p>}
        {loaded.kind === "error" && (
          <div className="pixel-box space-y-3 p-4">
            <p>{t("error")}</p>
            <button type="button" onClick={() => void load()} className="btn-arcade bg-cyan text-navy">
              ↻ {t("juraganRetry")}
            </button>
          </div>
        )}
        {loaded.kind === "not_configured" && <p className="pixel-box p-4 text-muted">{t("juraganNotConfigured")}</p>}
        {loaded.kind === "signed_out" && <SignIn />}
        {loaded.kind === "ready" && (
          <Dashboard state={loaded.state} onRenamed={() => void load()} onState={(s) => setLoaded({ kind: "ready", state: s })} />
        )}
      </div>
    </main>
  );
}

function SignIn() {
  const { t } = usePrefs();
  return (
    <div className="pixel-box space-y-4 p-5">
      <ul className="space-y-2 text-[var(--text)]">
        <li>💰 {t("juraganPitch1", { cash: formatRupiah(JURAGAN.startingCash) })}</li>
        <li>🤝 {t("juraganPitch2")}</li>
        <li>🛵 {t("juraganPitch3")}</li>
      </ul>
      {/* A plain link: the server starts the Google sign-in and redirects. */}
      <a href="/auth/login?next=%2Fjuragan" className="btn-arcade inline-flex items-center gap-2 bg-[var(--text)] text-navy">
        <span aria-hidden className="font-chat text-base font-bold">G</span> {t("juraganSignIn")}
      </a>
      <p className="text-xs text-muted">{t("juraganPrivacy")}</p>
    </div>
  );
}

function Dashboard({ state, onRenamed, onState }: { state: JuraganState; onRenamed: () => void; onState: (s: JuraganState) => void }) {
  const { t, prefs } = usePrefs();
  const now = useNow(15_000);
  const board = useBoard(state.cash, state.inventory.length);
  const myRank = board ? (board.top.find((e) => e.you) ?? board.me)?.rank ?? null : null;
  const energy = energyNow(state.energyStored, new Date(state.energyUpdatedAt), now, state.maxEnergy, state.refillSeconds);
  const minutesToRefill = energy.nextRefillAt ? Math.max(1, Math.ceil((energy.nextRefillAt.getTime() - now.getTime()) / 60_000)) : null;
  const goalShare = Math.min(1, state.netWorth / state.goal.price);
  const nextMilestone = JURAGAN.milestones.find((m) => m > state.netWorth) ?? null;
  const ends = new Date(state.season.endsAt);
  const daysLeft = Math.max(0, Math.ceil((ends.getTime() - now.getTime()) / 86_400_000));
  const hoursToPasar = Math.max(0, Math.ceil((new Date(state.nextPasarPagi).getTime() - now.getTime()) / 3_600_000));
  const seasonName = new Intl.DateTimeFormat(prefs.lang === "id" ? "id-ID" : "en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(ends.getTime() - 86_400_000));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Nickname name={state.player.name} onRenamed={onRenamed} />
        <div className="flex flex-wrap gap-2">
          {myRank !== null && (
            <span className="pixel border-2 border-kunyit px-2 py-1 text-[0.5rem] text-kunyit">🏆 {t("boardRankChip", { rank: myRank })}</span>
          )}
          <span className="pixel border-2 border-cyan px-2 py-1 text-[0.5rem] text-cyan">
            {t("juraganSeason", { name: seasonName, days: daysLeft })}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="pixel-box p-3">
          <div className="pixel text-[0.5rem] text-muted">{t("wallet")}</div>
          <div className="pixel money-glow mt-1 text-sm">{formatRupiah(state.cash)}</div>
        </div>
        <div className="pixel-box p-3">
          <div className="pixel text-[0.5rem] text-muted">{t("juraganNetWorth")}</div>
          <div className="pixel neon-text mt-1 text-sm">{formatRupiah(state.netWorth)}</div>
        </div>
      </div>

      <div className="pixel-box p-3">
        <div className="flex items-center justify-between">
          <div className="pixel text-[0.5rem] text-muted">⚡ {t("juraganEnergy")}</div>
          <div className="pixel text-[0.55rem] text-kunyit">
            {energy.energy}/{state.maxEnergy} ·{" "}
            {minutesToRefill === null ? t("juraganEnergyFull") : t("juraganEnergyNext", { min: minutesToRefill })}
          </div>
        </div>
        <div
          className="mt-2 flex gap-[2px]"
          role="meter"
          aria-label={t("juraganEnergy")}
          aria-valuemin={0}
          aria-valuemax={state.maxEnergy}
          aria-valuenow={energy.energy}
        >
          {Array.from({ length: state.maxEnergy }, (_, i) => (
            <div key={i} className="h-3 flex-1 border border-navy" style={{ background: i < energy.energy ? "var(--kunyit)" : "var(--navy-700)" }} />
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {t("juraganEnergyHow", { quick: JURAGAN.energyCost.quickTrade, haggle: JURAGAN.energyCost.haggle })}
        </p>
      </div>

      <div className="pixel-box p-3">
        <div className="flex items-center justify-between">
          <div className="pixel text-[0.5rem] text-muted">🎯 {t("juraganGoal")}</div>
          <div className="pixel text-[0.55rem] text-[var(--text)]">{Math.floor(goalShare * 100)}%</div>
        </div>
        <div className="mt-1 font-bold">
          🛵 {state.goal.name[prefs.lang]} · {formatRupiah(state.goal.price)}
        </div>
        <div className="mt-2 h-3 border-2 border-navy bg-[var(--navy-700)]">
          <div className="h-full bg-[var(--neon-green)]" style={{ width: `${goalShare * 100}%` }} />
        </div>
        {nextMilestone && (
          <p className="mt-2 text-xs text-muted">{t("juraganNextMilestone", { amount: formatRupiah(nextMilestone) })}</p>
        )}
      </div>

      {state.goal.reachedAt && (
        <div className="pixel-box anim-pop-flat border-[var(--neon-green)] p-4 text-center" style={{ borderColor: "var(--neon-green)" }}>
          <p className="display-slant text-2xl text-[var(--neon-green)]">🎉 {t("goalReachedTitle")}</p>
          <p className="mt-1 text-sm">{t("goalReachedBody")}</p>
        </div>
      )}

      <p className="pixel text-[0.5rem] text-muted">🌅 {t("juraganNextPasar", { hours: hoursToPasar })}</p>
      <Market state={state} energy={energy.energy} onState={onState} board={board} />

      <form action="/auth/signout" method="post">
        <input type="hidden" name="next" value="/juragan" />
        <button type="submit" className="btn-arcade bg-[var(--navy-700)] text-[var(--text)]">
          ⎋ {t("juraganSignOut")}
        </button>
      </form>
    </div>
  );
}

/** This season's leaderboard; reloads after trades (cash or goods changed). */
function useBoard(cash: number, goods: number): Leaderboard | null {
  const [board, setBoard] = useState<Leaderboard | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/juragan/leaderboard", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ board: Leaderboard }>) : null))
      .then((d) => {
        if (!cancelled && d) setBoard(d.board);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cash, goods]);
  return board;
}

function Nickname({ name, onRenamed }: { name: string; onRenamed: () => void }) {
  const { t } = usePrefs();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [error, setError] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/juragan/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: value }),
    });
    if (!r.ok) return setError(true);
    setEditing(false);
    setError(false);
    onRenamed();
  }

  if (!editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="display-slant text-xl">{name}</span>
        <button type="button" onClick={() => setEditing(true)} className="focus-ring text-sm text-muted hover:text-cyan" aria-label={t("juraganRename")}>
          ✏️
        </button>
      </div>
    );
  }
  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-2">
      <label htmlFor="juragan-name" className="sr-only">
        {t("juraganRename")}
      </label>
      <input
        id="juragan-name"
        value={value}
        maxLength={16}
        autoFocus
        onChange={(e) => setValue(e.target.value.replace(/[^\p{L}\p{N} .'-]/gu, "").slice(0, 16))}
        className={`focus-ring border-2 bg-navy px-2 py-1 text-[var(--text)] ${error ? "border-[var(--danger)]" : "border-cyan"}`}
      />
      <button type="submit" className="btn-arcade bg-cyan px-2 py-1 text-navy">
        ✓
      </button>
      <span className="basis-full text-xs text-muted">{t("boardNameHint")}</span>
    </form>
  );
}
