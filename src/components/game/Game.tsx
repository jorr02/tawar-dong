"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DmBubble, PlayerLine, SellerLine, TypingIndicator } from "@/components/chat/Chat";
import { GalakMeter, MaghribSun, MoneyCounter, PatienceBar, Toggle } from "@/components/hud/Hud";
import { useAccount } from "@/components/AccountProvider";
import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import { SellerScene } from "@/components/pixel/scenes";
import { isUnlocked } from "@/components/SellerSelect";
import { formatRupiah } from "@/lib/engine/price-parse";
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
import type { HaggleStartResponse } from "@/app/api/juragan/haggle/route";
import type { JuraganState, TradeResult } from "@/lib/juragan/store";
import type { ItemId, TradeSide } from "@/lib/juragan/market";
import type { StringKey } from "@/lib/i18n";
import type { SellerPublic } from "@/lib/sellers/catalog";
import { HaggleIntro, HaggleResult } from "@/components/juragan/HaggleScreens";
import { sfx } from "@/lib/sfx";
import { CallbackFx } from "./CallbackFx";
import { DevPanel } from "./DevPanel";
import { LoadingScreen } from "./LoadingScreen";
import { MissionIntro } from "./MissionIntro";
import { playerText, ResultScreen } from "./ResultScreen";

const MAX_CHARS = 400;
const MIN_LOADING_MS = 1200;

type Phase = "intro" | "playing" | "result";

const HAGGLE_ERRORS: Record<string, StringKey> = {
  no_energy: "tradeNoEnergy",
  no_cash: "tradeNoCash",
  limit: "tradeLimit",
  no_stock: "tradeNoStock",
  used: "haggleUsed",
  signed_out: "haggleSignedOut",
  not_traded_here: "error",
  error: "error",
};

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** A Mode Juragan haggle: same chat, but it starts by paying energy and a deal moves real (game) money. */
export type JuraganHaggle = { place: string; item: ItemId; side: TradeSide; qty: number; marketPrice: number };
type JuraganEnd = { trade: TradeResult | null; state: JuraganState | null; finalPrice: number | null };

function newKey(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function Game({ seller, juragan }: { seller: SellerPublic; juragan?: JuraganHaggle }) {
  const { prefs, setPref, t } = usePrefs();
  const account = useAccount();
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
  const step = seller.stepperStep;
  const [offer, setOffer] = useState(() => Math.round((seller.openingPrice * seller.stepperStartPct) / step) * step);
  const [devTurns, setDevTurns] = useState<DevTurnInfo[]>([]);
  type RoundEnd = { result: RoundResult; reveal: Reveal | null; share: string | null };
  const [pendingEnd, setPendingEnd] = useState<RoundEnd | null>(null);
  const [final, setFinal] = useState<RoundEnd | null>(null);
  const [callbackText, setCallbackText] = useState<string | null>(null);
  const [juraganEnd, setJuraganEnd] = useState<JuraganEnd | null>(null);
  const [juraganCash, setJuraganCash] = useState<number | null>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const dm = seller.chatStyle === "dm";
  const buying = seller.side === "buy";
  const defaultTerms = () => Object.fromEntries((seller.issues ?? []).map((i) => [i.id, i.defaultOption]));
  const [terms, setTerms] = useState<Record<string, string>>(defaultTerms);

  // Unlocks come from this browser and the account; wait until both are known.
  const locked = !juragan && account.status !== "loading" && !isUnlocked(seller, account.progress, account.unlockAll);
  const backHref = juragan ? "/juragan" : "/map";

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [transcript.length, sending]);

  async function start() {
    setStarting(true);
    setNotice(null);
    const started = Date.now();
    try {
      let data: StartResponse;
      if (juragan) {
        // Pays ⚡3 up front. A fresh key per start, so a retry after an error is a new haggle.
        const r = await fetch("/api/juragan/haggle", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: newKey(), place: juragan.place, item: juragan.item, qty: juragan.qty, side: juragan.side, honorific, lang: prefs.lang }),
        });
        const res = (await r.json().catch(() => ({ ok: false, error: "error" }))) as HaggleStartResponse;
        if (!res.ok) throw new Error(t(HAGGLE_ERRORS[res.error] ?? "error"));
        setJuraganCash(res.state.cash);
        data = res;
      } else {
        const r = await fetch("/api/round/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sellerId: seller.id, honorific, lang: prefs.lang }),
        });
        if (!r.ok) throw new Error(((await r.json()) as ApiError).message);
        data = (await r.json()) as StartResponse;
      }
      await sleep(Math.max(0, MIN_LOADING_MS - (Date.now() - started)));
      setToken(data.token);
      setHonorific(data.honorific);
      setView(data.view);
      setTranscript(data.transcript);
      setAnimateFrom(0);
      setDevTurns([]);
      setPendingEnd(null);
      setFinal(null);
      setJuraganEnd(null);
      setInput("");
      setOffer(Math.round((data.view.openingPrice * seller.stepperStartPct) / step) * step);
      setTerms(defaultTerms());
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
    const started = Date.now();

    try {
      const r = await fetch("/api/round/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          message,
          action,
          offer: opts.offer ?? null,
          terms: seller.issues ? terms : undefined,
          dev: prefs.dev && !juragan,
          lang: prefs.lang,
        }),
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

      // DM sellers "type" for 1–3 s, like a real chat.
      if (dm) {
        const typing = Math.min(3000, Math.max(1000, 600 + data.seller.text.length * 22));
        await sleep(Math.max(0, typing - (Date.now() - started)));
      }

      const moved = buying ? data.view.currentAsk > view.currentAsk : data.view.currentAsk < view.currentAsk;
      if (moved || (!buying && data.view.extras.length > view.extras.length)) sfx.coin();
      if (data.view.chilies > view.chilies) sfx.sizzle();
      if (data.seller.callback) {
        sfx.callback();
        setCallbackText(t("callbackShout", { h: honorific.toUpperCase() }));
      }

      setToken(data.token);
      setView(data.view);
      if (data.view.terms) setTerms(data.view.terms); // terms typed in chat update the dropdowns
      setAnimateFrom(before.length + 1);
      setTranscript([...before, data.player, data.seller]);
      if (data.dev) setDevTurns((d) => [...d, data.dev!]);
      if (data.result) {
        setPendingEnd({ result: data.result, reveal: data.reveal, share: data.share });
        if (!juragan && !data.result.unranked) account.recordResult(seller.id, data.result.grade, data.result.badges);
        if (data.juragan) setJuraganEnd({ ...data.juragan, finalPrice: data.view.status === "deal" ? data.result.finalPrice : null });
      }
    } catch {
      setTranscript(before);
      setInput(message);
      setNotice(t("error"));
    } finally {
      setSending(false);
    }
  }

  // After the last seller line is shown, move to the result screen.
  const onLastLineDone = useCallback(() => {
    if (!pendingEnd) return;
    window.setTimeout(() => {
      setFinal(pendingEnd);
      setPhase("result");
      window.scrollTo({ top: 0 });
    }, 1400);
  }, [pendingEnd]);

  function submitText(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    void send("message", { message: input });
  }

  const expression = view?.face ?? "neutral";
  const lastSellerIndex = transcript.findLastIndex((e) => e.role === "seller");
  const itemName = prefs.lang === "id" ? seller.item.name : seller.item.nameEn;
  const extrasValue = view?.extras.reduce((s, e) => s + e.value, 0) ?? 0;
  const active = view?.status === "active";

  if (locked) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden>
          🔒
        </p>
        <p className="display-slant text-2xl">{seller.name}</p>
        <p className="text-muted">{t("lockedHint", { name: "LV " + (seller.level - 1) })}</p>
        <Link href="/map" className="btn-arcade bg-kunyit text-navy">
          ◀ {t("backToMap")}
        </Link>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-[100dvh] flex-1 flex-col overflow-hidden">
      {/* Background scene + CRT layer (never over the chat text, which sits above it) */}
      <div className="absolute inset-0" aria-hidden>
        <SellerScene sellerId={seller.id} clockMinutes={view?.clockMinutes ?? seller.startClockMinutes ?? null} />
        {prefs.crt && <div className="crt-scanlines" />}
        {!dm && <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[rgba(11,8,32,0.35)] to-[rgba(11,8,32,0.85)]" />}
      </div>

      {/* Top bar */}
      <div className="relative z-20 flex items-center justify-between gap-1.5 px-3 pt-2">
        <Link href={backHref} className="pixel focus-ring border-2 border-muted/40 bg-navy/70 px-1.5 py-1 text-[0.55rem] text-[var(--text)]">
          ◀ {juragan ? t("haggleBack") : t("backToMap")}
        </Link>
        <div className="flex gap-1.5">
          <Toggle on={prefs.sound} onClick={() => setPref("sound", !prefs.sound)} label={t("sound")} icon={prefs.sound ? "🔊" : "🔇"} />
          <Toggle on={prefs.crt} onClick={() => setPref("crt", !prefs.crt)} label={t("crt")} icon="📺" />
          {!juragan && <Toggle on={prefs.dev} onClick={() => setPref("dev", !prefs.dev)} label={t("devPanel")} icon="⚙" />}
          <Toggle on={false} onClick={() => setPref("lang", prefs.lang === "id" ? "en" : "id")} label={t("lang")} icon="🌐" />
        </div>
      </div>

      {phase === "intro" && (
        <>
          {juragan ? (
            <HaggleIntro seller={seller} haggle={juragan} honorific={honorific} onHonorific={setHonorific} onStart={start} starting={starting} />
          ) : (
            <MissionIntro seller={seller} honorific={honorific} onHonorific={setHonorific} onStart={start} starting={starting} />
          )}
          {notice && <p className="relative z-10 pb-6 text-center text-sm text-kunyit">{notice}</p>}
        </>
      )}

      {phase === "result" && final && juragan && (
        <HaggleResult seller={seller} haggle={juragan} end={juraganEnd} />
      )}

      {phase === "result" && final && token && !juragan && (
        <ResultScreen seller={seller} result={final.result} reveal={final.reveal} transcript={transcript} token={token} share={final.share} onPlayAgain={() => setPhase("intro")} />
      )}

      {phase === "playing" && view && (
        <div className="relative z-10 mx-auto flex h-[calc(100dvh-2.75rem)] w-full max-w-2xl flex-col px-3 pb-3">
          {/* HUD */}
          <div className="pixel-box mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2">
            <div className="flex gap-5 sm:gap-6">
              <MoneyCounter label={juragan ? t("marketPriceHud") : buying ? t("minimumHud") : t("wallet")} value={view.playerBudget} />
              <div>
                <MoneyCounter label={buying ? t("bidHud") : t("ask")} value={view.currentAsk} tone="cyan" />
                {juragan && juragan.qty > 1 && (
                  <div className="pixel text-[0.45rem] text-muted">
                    ×{juragan.qty} = {formatRupiah(view.currentAsk * juragan.qty)}
                  </div>
                )}
                {extrasValue !== 0 && (
                  <div className="pixel text-[0.45rem] text-[var(--neon-green)]">
                    {buying ? t("dealValue") : t("effective")} {formatRupiah(view.effectiveAsk)}
                  </div>
                )}
              </div>
            </div>
            {juragan && juraganCash !== null && (
              <div>
                <MoneyCounter label={t("wallet")} value={juraganCash} />
                {juragan.side === "buy" && (
                  <div className="pixel text-[0.45rem] text-muted">
                    {t("haggleMaxPerPcs", { price: formatRupiah(Math.floor(juraganCash / juragan.qty)) })}
                  </div>
                )}
              </div>
            )}
            {seller.hasClock && view.clockMinutes !== null && <MaghribSun clockMinutes={view.clockMinutes} />}
            <GalakMeter chilies={view.chilies} label={t("galak")} />
          </div>

          {/* Portrait + mission strip (DM style gets an Instagram-like header instead) */}
          {dm ? (
            <div className="mt-3 flex items-center gap-3 rounded-t-2xl border-b border-[#e4d8f0] bg-white/95 px-3 py-2 text-[#1a1033]">
              <div className="rounded-full bg-gradient-to-tr from-[#ffc928] via-[#ff3df2] to-[#8a5cff] p-[2px]">
                <div className="overflow-hidden rounded-full bg-white">
                  <SellerPortrait sellerId={seller.id} expression={expression} size={40} />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold leading-tight">rara.linen</div>
                <div className="text-xs text-[#5a3a7a]">
                  {sending ? t("typing") : `🟢 ${t("activeNow")}`} · HARGA PAS, NO NEGO 🙅‍♀️
                </div>
              </div>
              <div className="w-16">
                <PatienceBar patience={view.patience} max={view.patienceMax} label={t("patience")} />
              </div>
            </div>
          ) : (
            <div className="mt-3 flex items-center gap-3">
              <div className="shrink-0">
                <div className="border-4 border-navy bg-[var(--navy-700)] shadow-[4px_4px_0_var(--navy-900)]">
                  <SellerPortrait sellerId={seller.id} expression={expression} size={64} />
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
                  <span aria-hidden>{seller.item.emoji}</span> {itemName} · <span className={`text-muted ${buying ? "" : "line-through"}`}>
                    {formatRupiah(view.openingPrice)}
                    {seller.unit?.[prefs.lang] ?? ""}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Extras: bundle and perks */}
          {!buying && view.extras.length > 0 && (
            <div className={`flex flex-wrap gap-1.5 ${dm ? "bg-white/95 px-3 pb-2" : "mt-2"}`} aria-label={t("perks")}>
              {view.extras.map((e) => (
                <span key={e.id} className="pixel border-2 border-[var(--neon-green)] bg-navy/85 px-1.5 py-1 text-[0.45rem] text-[var(--neon-green)]">
                  {e.id === "bundle" ? "📦" : "🎁"} {e.label[prefs.lang]} · {formatRupiah(e.value)}
                </span>
              ))}
            </div>
          )}

          {/* Chat */}
          <div
            className={`chat-scroll flex-1 space-y-4 overflow-y-auto pr-1 pt-3 ${dm ? "rounded-b-2xl bg-white/90 px-3 pb-3" : "mt-3"}`}
            aria-live="polite"
          >
            {transcript.map((e, i) => {
              const isLast = i === lastSellerIndex;
              if (dm) {
                return (
                  <DmBubble
                    key={i}
                    side={e.role}
                    text={e.role === "player" ? playerText(e, t) : e.text}
                    sub={e.role === "player" && e.offer && e.text ? formatRupiah(e.offer) : undefined}
                    onShown={isLast ? onLastLineDone : undefined}
                  />
                );
              }
              return e.role === "seller" ? (
                <SellerLine
                  key={i}
                  sellerId={seller.id}
                  name={seller.name}
                  text={e.text}
                  expression={isLast ? expression : "neutral"}
                  animate={i >= animateFrom}
                  tag={
                    e.callback
                      ? "!!"
                      : e.interest === "irresistible"
                        ? t("interestIrresistible")
                        : e.interest === "strong"
                          ? t("interestStrong")
                          : undefined
                  }
                  onDone={isLast ? onLastLineDone : undefined}
                />
              ) : (
                <PlayerLine key={i} text={playerText(e, t)} sub={e.offer && e.text ? formatRupiah(e.offer) : undefined} />
              );
            })}
            {sending && !dm && <TypingIndicator name={seller.name} label={t("typing")} />}
            {sending && dm && (
              <div className="w-14 rounded-3xl rounded-bl-md bg-[#f1eef6] px-3 py-2 text-[#5a3a7a]" role="status" aria-label={t("typing")}>
                <span className="anim-blink">•••</span>
              </div>
            )}
            {notice && <p className="pixel-box px-3 py-2 text-sm text-kunyit">💬 {notice}</p>}
            <div ref={chatEnd} />
          </div>

          {/* Controls */}
          <div className="mt-3 space-y-2">
            {seller.issues && (
              <fieldset className="pixel-box grid grid-cols-3 gap-2 px-2 py-2" disabled={!active || sending}>
                <legend className="pixel sr-only">{t("termsTitle")}</legend>
                {seller.issues.map((issue) => {
                  const chosen = issue.options.find((o) => o.id === terms[issue.id]);
                  const cost = chosen?.yourCost ?? 0;
                  return (
                    <label key={issue.id} className="flex min-w-0 flex-col gap-1">
                      <span className="pixel text-[0.45rem] text-muted">{issue.label[prefs.lang]}</span>
                      <select
                        value={terms[issue.id]}
                        onChange={(e) => setTerms((tm) => ({ ...tm, [issue.id]: e.target.value }))}
                        className="focus-ring w-full border-2 border-cyan bg-navy px-1 py-1.5 text-xs text-[var(--text)]"
                      >
                        {issue.options.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.label[prefs.lang]}
                          </option>
                        ))}
                      </select>
                      <span className={`text-[0.65rem] leading-tight ${cost > 0 ? "text-kunyit" : cost < 0 ? "text-[var(--neon-green)]" : "text-muted"}`}>
                        {cost > 0
                          ? t("yourCost", { price: formatRupiah(cost) + (seller.unit?.[prefs.lang] ?? "") })
                          : cost < 0
                            ? t("yourSaving", { price: formatRupiah(-cost) + (seller.unit?.[prefs.lang] ?? "") })
                            : "—"}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            )}
            <form onSubmit={submitText} className="flex gap-2">
              <label htmlFor="msg" className="sr-only">
                {buying ? t("placeholderBuy") : t("placeholder")}
              </label>
              <input
                id="msg"
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_CHARS))}
                maxLength={MAX_CHARS}
                placeholder={buying ? t("placeholderBuy") : t("placeholder")}
                disabled={!active}
                autoComplete="off"
                className="focus-ring min-w-0 flex-1 border-2 border-cyan bg-navy/90 px-3 py-2.5 font-chat text-[var(--text)] placeholder:text-muted/70"
              />
              <button type="submit" disabled={sending || !input.trim() || !active} className="btn-arcade bg-cyan text-navy">
                {t("send")}
              </button>
            </form>
            {input.length > MAX_CHARS - 50 && (
              <p className="pixel text-right text-[0.5rem] text-muted">
                {input.length}/{MAX_CHARS}
              </p>
            )}

            <div className="flex flex-wrap items-stretch gap-2">
              <div className="flex items-stretch border-2 border-kunyit bg-navy/90">
                <button
                  type="button"
                  onClick={() => setOffer((o) => Math.max(buying ? view.currentAsk : step, o - step))}
                  className="focus-ring px-3 text-lg font-bold text-kunyit"
                  aria-label="−"
                >
                  −
                </button>
                <output className="pixel money-glow flex min-w-[6.5rem] items-center justify-center text-[0.6rem]" aria-live="off">
                  {formatRupiah(offer)}
                </output>
                <button
                  type="button"
                  onClick={() => setOffer((o) => Math.min(buying ? view.openingPrice * 3 : view.currentAsk, o + step))}
                  className="focus-ring px-3 text-lg font-bold text-kunyit"
                  aria-label="+"
                >
                  +
                </button>
              </div>
              <button type="button" disabled={sending || !active} onClick={() => send("offer", { message: input, offer })} className="btn-arcade bg-kunyit text-navy">
                💸 {buying ? t("sellOffer") : t("offer")}
              </button>
              <button
                type="button"
                disabled={sending || !active}
                onClick={() => send("accept")}
                className="btn-arcade bg-[var(--neon-green)] text-navy"
                title={formatRupiah(view.currentAsk)}
              >
                🤝 {t("deal")} <span className="hidden sm:inline">{formatRupiah(view.currentAsk)}</span>
              </button>
              <button
                type="button"
                disabled={sending || !active}
                onClick={() => send("walk_away")}
                className="btn-arcade bg-magenta text-navy"
                title={view.walkedAway ? t("walkAwayUsed") : undefined}
              >
                🚶 {t("walkAway")}
              </button>
              {seller.bundle && !view.bundled && (
                <button
                  type="button"
                  disabled={sending || !active}
                  onClick={() => send("bundle")}
                  className="btn-arcade bg-[#8a5cff] text-white"
                  title={t("bundleTitle", { item: seller.bundle.label[prefs.lang], price: formatRupiah(seller.bundle.value) })}
                >
                  📦 {t("bundleBtn")} <span className="hidden sm:inline">+{seller.bundle.label[prefs.lang]}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {starting && <LoadingScreen />}
      {callbackText && <CallbackFx text={callbackText} onDone={() => setCallbackText(null)} />}
      {prefs.dev && !juragan && phase !== "intro" && <DevPanel turns={devTurns} onClose={() => setPref("dev", false)} />}
    </main>
  );
}
