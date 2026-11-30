"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { PlayerLine, SellerLine } from "@/components/chat/Chat";
import { usePrefs } from "@/components/PrefsProvider";
import { SellerPortrait } from "@/components/pixel/portraits";
import { formatRupiah } from "@/lib/engine/price-parse";
import { BADGES } from "@/lib/game/badges";
import type { Debrief, DebriefResponse, Reveal, RoundResult, TranscriptEntry } from "@/lib/game/types";
import type { SellerPublic } from "@/lib/sellers/catalog";
import { sfx } from "@/lib/sfx";

function CoinBurst() {
  const coins = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 90 + (i % 4) * 35;
        return { dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist - 40, delay: (i % 5) * 40 };
      }),
    [],
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
      {coins.map((c, i) => (
        <span
          key={i}
          className="absolute text-2xl"
          style={{
            animation: `coin 1100ms ease-out ${c.delay}ms both`,
            ["--dx" as string]: `${c.dx}px`,
            ["--dy" as string]: `${c.dy}px`,
          }}
        >
          🪙
        </span>
      ))}
    </div>
  );
}

function endReasonKey(reason: string | null) {
  switch (reason) {
    case "walked_away":
      return "noDealWalked" as const;
    case "mood":
      return "noDealMood" as const;
    case "maghrib":
      return "noDealMaghrib" as const;
    case "max_turns":
      return "noDealMaxTurns" as const;
    case "insulted":
      return "noDealInsulted" as const;
    default:
      return "noDealPatience" as const;
  }
}

export function ResultScreen({
  seller,
  result,
  reveal,
  transcript,
  token,
  share,
  onPlayAgain,
}: {
  seller: SellerPublic;
  result: RoundResult;
  reveal: Reveal | null;
  transcript: TranscriptEntry[];
  token: string;
  share: string | null;
  onPlayAgain: () => void;
}) {
  const { t, prefs } = usePrefs();
  const [debrief, setDebrief] = useState<Debrief | null>(null);
  const [debriefError, setDebriefError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const deal = result.outcome === "deal";
  const buying = seller.side === "buy";
  const unit = seller.unit?.[prefs.lang] ?? "";

  useEffect(() => {
    if (deal) sfx.jingle();
    else sfx.fail();
  }, [deal]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/round/debrief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, lang: prefs.lang }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as DebriefResponse;
      })
      .then((d) => !cancelled && setDebrief(d.debrief))
      .catch(() => !cancelled && setDebriefError(true));
    return () => {
      cancelled = true;
    };
    // Only fetch once per round; switching language later doesn't refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const moments = new Map((debrief?.key_moments ?? []).map((m) => [m.turn, m]));

  const cardUrl = share ? `/api/card?d=${encodeURIComponent(share)}&lang=${prefs.lang}` : null;
  const shareUrl = () => (share ? `${window.location.origin}/share?d=${encodeURIComponent(share)}&lang=${prefs.lang}` : window.location.origin);

  function shareText(): string {
    const unit = seller.unit?.[prefs.lang] ?? "";
    return [
      `Tawar Dong! · ${seller.name} (${seller.location})`,
      deal
        ? `${seller.item.emoji} ${formatRupiah(seller.openingPrice)}${unit} → ${formatRupiah(result.effectivePrice!)}${unit} · Grade ${result.grade} · ${Math.round((result.discountCaptured ?? 0) * 100)}%`
        : `${seller.item.emoji} DEAL GAGAL`,
      result.badges.length ? result.badges.map((b) => `${BADGES[b].emoji} ${BADGES[b].name}`).join(" ") : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  /** Native share sheet on phones; copy text + link elsewhere. */
  async function shareLink() {
    const url = shareUrl();
    try {
      if (navigator.share) {
        await navigator.share({ title: "Tawar Dong!", text: shareText(), url });
        return;
      }
    } catch {
      /* cancelled or unsupported: fall back to copying */
    }
    try {
      await navigator.clipboard.writeText(`${shareText()}\n${url}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  /** Share the card image as a file where supported, otherwise download it. */
  async function downloadCard() {
    if (!cardUrl) return;
    setCardBusy(true);
    try {
      const blob = await (await fetch(cardUrl)).blob();
      const file = new File([blob], `tawar-dong-${seller.id}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Tawar Dong!", text: shareText() });
      } else {
        const href = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = href;
        a.download = file.name;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(href), 1000);
      }
    } catch {
      /* cancelled */
    } finally {
      setCardBusy(false);
    }
  }

  return (
    <div className="relative z-10 mx-auto w-full max-w-2xl space-y-5 px-4 py-6">
      {/* Banner */}
      <section className="relative flex flex-col items-center py-4 text-center">
        {deal && <CoinBurst />}
        <h1 className={`display-slant anim-pop text-5xl sm:text-6xl ${deal ? "text-kunyit" : "text-[var(--danger)]"}`}>
          {deal ? t("dealSuccess") : t("dealFailed")}
        </h1>
        {deal ? (
          <>
            {(result.savings ?? 0) > 0 && <p className="pixel money-glow mt-4 text-sm sm:text-base">{buying
                ? t("gained", { amount: formatRupiah(result.savings ?? 0), unit })
                : t("saved", { amount: formatRupiah(result.savings ?? 0) })}</p>}
            {result.overBudget && <p className="mt-2 text-sm font-bold text-[var(--sunset-orange)]">{buying ? t("belowMinimum") : t("boncos")}</p>}
          </>
        ) : (
          <div className="mt-4 flex flex-col items-center gap-2">
            <div className="anim-bob">
              <SellerPortrait sellerId={seller.id} expression="annoyed" size={72} />
            </div>
            <p className="text-sm text-muted">
              👋 {t(endReasonKey(result.endReason))}
            </p>
          </div>
        )}
      </section>

      {deal && (
        <section className="pixel-box grid grid-cols-3 items-center gap-3 p-4">
          <div>
            <div className="pixel text-[0.5rem] text-muted">{buying ? t("dealValueLabel") : result.extrasValue ? t("effectivePrice") : t("finalPrice")}</div>
            <div className="pixel money-glow text-xs sm:text-sm">{formatRupiah(result.effectivePrice!)}</div>
            {result.extrasValue !== 0 && (
              <div className="mt-1 text-[0.65rem] leading-tight text-muted">
                {formatRupiah(result.finalPrice!)} {result.extrasValue > 0 ? "−" : "+"} {formatRupiah(Math.abs(result.extrasValue))}
              </div>
            )}
          </div>
          <div>
            <div className="pixel text-[0.5rem] text-muted">{buying ? t("bestCaptured") : t("discountCaptured")}</div>
            <div className="pixel neon-text text-xs sm:text-sm">{Math.round((result.discountCaptured ?? 0) * 100)}%</div>
          </div>
          <div className="flex justify-center">
            <div
              className="display-slant anim-pop flex h-20 w-20 items-center justify-center border-4 border-kunyit text-5xl text-kunyit"
              style={{ animationDelay: "500ms", transform: "rotate(-8deg)" }}
              aria-label={`Grade ${result.grade}`}
            >
              {result.grade}
            </div>
          </div>
        </section>
      )}

      {result.unranked && <p className="pixel text-center text-[0.5rem] text-kunyit">{t("unranked")}</p>}

      {/* Badges */}
      <section className="pixel-box p-4">
        <h2 className="pixel mb-3 text-[0.6rem] text-cyan">{t("badges")}</h2>
        {result.badges.length === 0 ? (
          <p className="text-sm text-muted">{t("noBadges")}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {result.badges.map((b) => (
              <li key={b} className="flex items-center gap-3 border-2 border-kunyit/50 bg-kunyit/10 p-2">
                <span className="text-2xl" aria-hidden>
                  {BADGES[b].emoji}
                </span>
                <div>
                  <div className="font-bold">{BADGES[b].name}</div>
                  <div className="text-xs text-muted">{BADGES[b].desc[prefs.lang]}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Reveal */}
      {reveal && (
        <section className="pixel-box border-magenta p-4" style={{ borderColor: "var(--neon-magenta)" }}>
          <h2 className="pixel mb-3 text-[0.6rem] text-magenta">🔓 {t("revealTitle")}</h2>
          <p className="pixel money-glow text-[0.65rem] leading-relaxed">{t(buying ? "revealCeiling" : "revealFloor", { name: seller.name, price: formatRupiah(reveal.baseFloor) + unit })}</p>
          {reveal.bestEffectivePrice !== null && (
            <p className="pixel mt-2 text-[0.55rem] leading-relaxed text-[var(--neon-green)]">
              {t(buying ? "revealBestValue" : "revealBest", { price: formatRupiah(reveal.bestEffectivePrice) + unit })}
            </p>
          )}
          <p className="mt-3 font-bold">
            {reveal.emoji} {reveal.traitName}
          </p>
          <p className="mt-1 text-sm text-[var(--text)]">{reveal.text}</p>
        </section>
      )}

      {/* Debrief */}
      <section className="pixel-box p-4">
        <h2 className="pixel mb-3 text-[0.6rem] text-cyan">🎓 {t("debriefTitle")}</h2>
        {!debrief && !debriefError && <p className="anim-blink text-sm text-muted">{t("debriefLoading")}</p>}
        {debriefError && <p className="text-sm text-muted">{t("error")}</p>}
        {debrief && (
          <div className="space-y-3">
            <p className="text-lg font-bold">{debrief.headline}</p>
            {debrief.concepts.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label={t("concepts")}>
                {debrief.concepts.map((c) => (
                  <span key={c} className="pixel border-2 border-cyan px-2 py-1 text-[0.5rem] text-cyan">
                    {c}
                  </span>
                ))}
              </div>
            )}
            <p className="border-l-4 border-kunyit pl-3 text-sm">
              <span className="font-bold text-kunyit">{t("tip")}: </span>
              {debrief.tip}
            </p>
          </div>
        )}
      </section>

      {/* Annotated replay */}
      <section className="pixel-box p-4">
        <h2 className="pixel mb-4 text-[0.6rem] text-cyan">📼 {t("replayTitle")}</h2>
        <div className="space-y-4">
          {transcript.map((e, i) => {
            const m = e.role === "player" ? moments.get(e.turn) : undefined;
            const note = m ? (
              <div className="mt-1 max-w-[85%] border-2 border-kunyit bg-kunyit/10 px-2 py-1.5 text-left text-xs">
                <span className="pixel mr-1 bg-kunyit px-1 text-[0.45rem] text-navy">{m.tactic}</span>
                {m.comment}
              </div>
            ) : null;
            return e.role === "seller" ? (
              <SellerLine key={i} sellerId={seller.id} name={seller.name} text={e.text} expression="neutral" animate={false} />
            ) : (
              <PlayerLine key={i} text={playerText(e, t)} sub={e.tactics?.filter((x) => x !== "none").join(" · ")} annotation={note} />
            );
          })}
        </div>
      </section>

      {/* Share card */}
      {cardUrl && (
        <section className="pixel-box p-4">
          <h2 className="pixel mb-3 text-[0.6rem] text-cyan">🖼 {t("shareCard")}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element -- generated PNG from our own route */}
          <img src={cardUrl} alt={t("shareCard")} width={1200} height={630} className="h-auto w-full border-2 border-navy" loading="lazy" />
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={onPlayAgain} className="btn-arcade flex-1 bg-kunyit text-navy">
          ↻ {t("playAgain")}
        </button>
        <button type="button" onClick={shareLink} className="btn-arcade flex-1 bg-cyan text-navy">
          {copied ? `✓ ${t("copied")}` : `⇪ ${t("share")}`}
        </button>
        {cardUrl && (
          <button type="button" onClick={downloadCard} disabled={cardBusy} className="btn-arcade flex-1 bg-magenta text-navy">
            ⤓ {t("downloadCard")}
          </button>
        )}
        <Link href="/map" className="btn-arcade flex-1 bg-[var(--navy-700)] text-center text-[var(--text)]">
          🗺 {t("backToMap")}
        </Link>
      </div>
    </div>
  );
}

export function playerText(e: TranscriptEntry, t: ReturnType<typeof usePrefs>["t"]): string {
  if (e.action === "walk_away") return t("playerWalked");
  if (e.action === "accept") return t("playerAccepted");
  if (e.action === "bundle" && !e.text) return t("playerBundled");
  if (!e.text && e.offer) return t("playerOffered", { price: formatRupiah(e.offer) });
  return e.text;
}
