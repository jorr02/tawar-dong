"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PlayerLine, SellerLine, TypingIndicator } from "@/components/chat/Chat";
import { GalakMeter, MaghribSun, MoneyCounter, PatienceBar, Toggle } from "@/components/hud/Hud";
import { usePrefs } from "@/components/PrefsProvider";
import { BuSitiPortrait } from "@/components/pixel/BuSitiPortrait";
import { TanahAbangScene } from "@/components/pixel/TanahAbangScene";
import { formatRupiah } from "@/lib/engine/price-parse";
import { saveResult } from "@/lib/game/badges";
import type {
  ApiError,
  DevTurnInfo,
  Honorific,
  PlayerAction,
  PublicView,
  Reveal,
  RoundResult,
  StartResponse,
  TranscriptEntry,
  TurnResponse,
} from "@/lib/game/types";
import type { SellerPublic } from "@/lib/sellers/catalog";
import { sfx } from "@/lib/sfx";
import { CallbackFx } from "./CallbackFx";
import { DevPanel } from "./DevPanel";
import { MissionIntro } from "./MissionIntro";
import { playerText, ResultScreen } from "./ResultScreen";

const MAX_CHARS = 400;

type Phase = "intro" | "playing" | "result";

export function Game({ seller }: { seller: SellerPublic }) {
  const { prefs, setPref, t } = usePrefs();
  const [phase, setPhase] = useState<Phase>("intro");
  const [honorific, setHonorific] = useState<Honorific>("Kak");
  const [token, setToken] = useState<string | null>(null);
  const [view, setView] = useState<PublicView | null>(null);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [animateFrom, setAnimateFrom] = useState(0); // transcript index from which seller lines animate
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const step = seller.openingPrice >= 2_000_000 ? 100_000 : 5_000;
  const [offer, setOffer] = useState(() => Math.round((seller.openingPrice * 0.45) / step) * step);
  const [devTurns, setDevTurns] = useState<DevTurnInfo[]>([]);
  const [pendingEnd, setPendingEnd] = useState<{ result: RoundResult; reveal: Reveal | null } | null>(null);
  const [final, setFinal] = useState<{ result: RoundResult; reveal: Reveal | null } | null>(null);
  const [callbackText, setCallbackText] = useState<string | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript.length, sending]);

  async function start() {
    setStarting(true);
    setNotice(null);
    try {
      const r = await fetch("/api/round/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId: seller.id, honorific }),
      });
      if (!r.ok) throw new Error(((await r.json()) as ApiError).message);
      const data = (await r.json()) as StartResponse;
      setToken(data.token);
      setView(data.view);
      setTranscript(data.transcript);
      setAnimateFrom(0);
      setDevTurns([]);
      setPendingEnd(null);
      setFinal(null);
      setInput("");
      setPhase("playing");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : t("error"));
    } finally {
      setStarting(false);
    }
  }

  async function send(action: PlayerAction, opts: { message?: string; offer?: number | null } = {}) {
    if (!token || !view || sending || view.status !== "active") return;
    const message = (opts.message ?? "").trim().slice(0, MAX_CHARS);
    const optimistic: TranscriptEntry = { role: "player", text: message, turn: view.turn + 1, action, offer: opts.offer ?? null };
    const before = transcript;
    setTranscript([...before, optimistic]);
    setInput("");
    setNotice(null);
    setSending(true);
    if (action === "walk_away") sfx.walk();

    try {
      const r = await fetch("/api/round/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, message, action, offer: opts.offer ?? null, dev: prefs.dev, lang: prefs.lang }),
      });
      if (!r.ok) {
        const err = (await r.json().catch(() => ({ message: t("error") }))) as ApiError;
        // Turn not consumed: undo the optimistic bubble and give the text back.
        setTranscript(before);
        setInput(message);
        setNotice(err.error === "bad_session" ? t("sessionExpired") : err.message);
        return;
      }
      const data = (await r.json()) as TurnResponse;

      if (data.view.currentAsk < view.currentAsk) sfx.coin();
      if (data.view.chilies > view.chilies) sfx.sizzle();
      if (data.seller.callback) {
        sfx.callback();
        setCallbackText(t("callbackShout", { h: honorific.toUpperCase() }));
      }

      setToken(data.token);
      setView(data.view);
      setAnimateFrom(before.length + 1);
      setTranscript([...before, data.player, data.seller]);
      if (data.dev) setDevTurns((d) => [...d, data.dev!]);
      if (data.result) {
        setPendingEnd({ result: data.result, reveal: data.reveal });
        if (!data.result.unranked) saveResult(seller.id, data.result.grade, data.result.badges);
      }
    } catch {
      setTranscript(before);
      setInput(message);
      setNotice(t("error"));
    } finally {
      setSending(false);
    }
  }

  // After the last seller line finishes typing, show the result screen.
  const onLastLineDone = useCallback(() => {
    if (!pendingEnd) return;
    const id = window.setTimeout(() => {
      setFinal(pendingEnd);
      setPhase("result");
      window.scrollTo({ top: 0 });
    }, 1400);
    return () => window.clearTimeout(id);
  }, [pendingEnd]);

  function submitText(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    void send("message", { message: input });
  }

  const expression = view?.face ?? "neutral";
  const lastSellerIndex = transcript.findLastIndex((e) => e.role === "seller");

  return (
    <main className="relative flex min-h-[100dvh] flex-1 flex-col overflow-hidden">
      {/* Background scene + CRT layer (never over the chat text, which sits above it) */}
      <div className="absolute inset-0" aria-hidden>
        <TanahAbangScene clockMinutes={view?.clockMinutes ?? seller.startClockMinutes ?? null} />
        {prefs.crt && <div className="crt-scanlines" />}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[rgba(11,8,32,0.35)] to-[rgba(11,8,32,0.85)]" />
      </div>

      {/* Settings */}
      <div className="relative z-20 flex justify-end gap-1.5 px-3 pt-2">
        <Toggle on={prefs.sound} onClick={() => setPref("sound", !prefs.sound)} label={t("sound")} icon={prefs.sound ? "🔊" : "🔇"} />
        <Toggle on={prefs.crt} onClick={() => setPref("crt", !prefs.crt)} label={t("crt")} icon="📺" />
        <Toggle on={prefs.dev} onClick={() => setPref("dev", !prefs.dev)} label={t("devPanel")} icon="⚙" />
        <Toggle on={false} onClick={() => setPref("lang", prefs.lang === "id" ? "en" : "id")} label={t("lang")} icon="🌐" />
      </div>

      {phase === "intro" && (
        <>
          <MissionIntro seller={seller} honorific={honorific} onHonorific={setHonorific} onStart={start} starting={starting} />
          {notice && <p className="relative z-10 pb-6 text-center text-sm text-kunyit">{notice}</p>}
        </>
      )}

      {phase === "result" && final && token && (
        <ResultScreen seller={seller} result={final.result} reveal={final.reveal} transcript={transcript} token={token} onPlayAgain={() => setPhase("intro")} />
      )}

      {phase === "playing" && view && (
        <div className="relative z-10 mx-auto flex h-[calc(100dvh-2.5rem)] w-full max-w-2xl flex-col px-3 pb-3">
          {/* HUD */}
          <div className="pixel-box mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2">
            <div className="flex gap-3 sm:gap-4">
              <MoneyCounter label={t("wallet")} value={view.playerBudget} />
              <MoneyCounter label={t("ask")} value={view.currentAsk} tone="cyan" />
            </div>
            {seller.hasClock && view.clockMinutes !== null && <MaghribSun clockMinutes={view.clockMinutes} />}
            <GalakMeter chilies={view.chilies} label={t("galak")} />
          </div>

          {/* Portrait + mission strip */}
          <div className="mt-3 flex items-center gap-3">
            <div className="shrink-0">
              <div className="border-4 border-navy bg-[var(--navy-700)] shadow-[4px_4px_0_var(--navy-900)]">
                <BuSitiPortrait expression={expression} size={64} />
              </div>
              <div className="mt-1.5 w-[72px]">
                <PatienceBar patience={view.patience} max={view.patienceMax} label={t("patience")} />
              </div>
            </div>
            <div className="min-w-0 flex-1 text-sm">
              <div className="display-slant text-lg leading-none">{seller.name}</div>
              <div className="pixel mt-1 text-[0.5rem] text-muted">
                {seller.location} · {t("patience")} {view.patience}/{view.patienceMax}
              </div>
              <div className="mt-1 truncate">
                <span aria-hidden>{seller.item.emoji}</span> {prefs.lang === "id" ? seller.item.name : seller.item.nameEn} ·{" "}
                <span className="text-muted line-through">{formatRupiah(view.openingPrice)}</span>
              </div>
            </div>
          </div>

          {/* Chat */}
          <div className="chat-scroll mt-3 flex-1 space-y-4 overflow-y-auto pr-1 pt-3" aria-live="polite">
            {transcript.map((e, i) =>
              e.role === "seller" ? (
                <SellerLine
                  key={i}
                  name={seller.name}
                  text={e.text}
                  expression={i === lastSellerIndex ? expression : "neutral"}
                  animate={i >= animateFrom}
                  tag={e.callback ? "!!" : undefined}
                  onDone={i === lastSellerIndex ? onLastLineDone : undefined}
                />
              ) : (
                <PlayerLine key={i} text={playerText(e, t)} sub={e.offer && e.text ? formatRupiah(e.offer) : undefined} />
              ),
            )}
            {sending && <TypingIndicator name={seller.name} label={t("typing")} />}
            {notice && <p className="pixel-box px-3 py-2 text-sm text-kunyit">💬 {notice}</p>}
            <div ref={chatEnd} />
          </div>

          {/* Controls */}
          <div className="mt-3 space-y-2">
            <form onSubmit={submitText} className="flex gap-2">
              <label htmlFor="msg" className="sr-only">
                {t("placeholder")}
              </label>
              <input
                id="msg"
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
                maxLength={MAX_CHARS}
                placeholder={t("placeholder")}
                disabled={view.status !== "active"}
                autoComplete="off"
                className="focus-ring min-w-0 flex-1 border-2 border-cyan bg-navy/90 px-3 py-2.5 font-chat text-[var(--text)] placeholder:text-muted/70"
              />
              <button type="submit" disabled={sending || !input.trim() || view.status !== "active"} className="btn-arcade bg-cyan text-navy">
                {t("send")}
              </button>
            </form>
            {input.length > MAX_CHARS - 50 && <p className="pixel text-right text-[0.5rem] text-muted">{input.length}/{MAX_CHARS}</p>}

            <div className="flex flex-wrap items-stretch gap-2">
              <div className="flex items-stretch border-2 border-kunyit bg-navy/90">
                <button
                  type="button"
                  onClick={() => setOffer((o) => Math.max(step, o - step))}
                  className="focus-ring px-3 text-lg font-bold text-kunyit"
                  aria-label="−"
                >
                  −
                </button>
                <output className="pixel money-glow flex min-w-[6.5rem] items-center justify-center text-[0.65rem]" aria-live="off">
                  {formatRupiah(offer)}
                </output>
                <button
                  type="button"
                  onClick={() => setOffer((o) => Math.min(view.currentAsk, o + step))}
                  className="focus-ring px-3 text-lg font-bold text-kunyit"
                  aria-label="+"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                disabled={sending || view.status !== "active"}
                onClick={() => send("offer", { message: input, offer })}
                className="btn-arcade bg-kunyit text-navy"
              >
                💸 {t("offer")}
              </button>
              <button
                type="button"
                disabled={sending || view.status !== "active"}
                onClick={() => send("accept")}
                className="btn-arcade bg-[var(--neon-green)] text-navy"
                title={formatRupiah(view.currentAsk)}
              >
                🤝 {t("deal")} <span className="hidden sm:inline">{formatRupiah(view.currentAsk)}</span>
              </button>
              <button
                type="button"
                disabled={sending || view.status !== "active"}
                onClick={() => send("walk_away")}
                className="btn-arcade bg-magenta text-navy"
                title={view.walkedAway ? t("walkAwayUsed") : undefined}
              >
                🚶 {t("walkAway")}
              </button>
            </div>
          </div>
        </div>
      )}

      {callbackText && <CallbackFx text={callbackText} onDone={() => setCallbackText(null)} />}
      {prefs.dev && phase !== "intro" && <DevPanel turns={devTurns} onClose={() => setPref("dev", false)} />}
    </main>
  );
}
