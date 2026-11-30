"use client";

import { usePrefs } from "@/components/PrefsProvider";
import { formatRupiah } from "@/lib/engine/price-parse";
import type { DevTurnInfo } from "@/lib/game/types";

function decisionSummary(d: DevTurnInfo["decision"]): string {
  switch (d.kind) {
    case "counter":
      return `COUNTER in [${formatRupiah(d.range[0])} – ${formatRupiah(d.range[1])}]`;
    case "deal":
      return `DEAL @ ${formatRupiah(d.price)} (${d.reason})`;
    case "callback":
      return `CALLBACK @ ${formatRupiah(d.price)}`;
    case "let_go":
      return "LET_GO (no callback)";
    case "end":
      return `END (${d.reason})`;
  }
}

function Row({ k, v, warn }: { k: string; v: React.ReactNode; warn?: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-white/5 py-1">
      <span className="text-muted">{k}</span>
      <span className={`text-right ${warn ? "text-kunyit" : "text-[var(--text)]"}`}>{v}</span>
    </div>
  );
}

export function DevPanel({ turns, onClose }: { turns: DevTurnInfo[]; onClose: () => void }) {
  const { t } = usePrefs();
  const totalIn = turns.reduce((s, x) => s + (x.usage?.input_tokens ?? 0), 0);
  const totalOut = turns.reduce((s, x) => s + (x.usage?.output_tokens ?? 0), 0);

  return (
    <aside
      className="fixed inset-y-0 right-0 z-30 flex w-full flex-col border-l-4 border-cyan bg-[var(--navy-900)] sm:w-[440px]"
      aria-label={t("devPanel")}
    >
      <header className="flex items-center justify-between border-b-2 border-cyan/40 px-4 py-3">
        <div>
          <h2 className="pixel text-xs neon-text">⚙ {t("devPanel").toUpperCase()}</h2>
          <p className="mt-1 text-xs text-muted">{t("devWarn")}</p>
        </div>
        <button type="button" onClick={onClose} className="focus-ring pixel border-2 border-muted/50 px-2 py-1 text-xs" aria-label="Close">
          ✕
        </button>
      </header>

      <div className="border-b border-white/10 px-4 py-2 font-mono text-[11px] text-muted">
        <div>browser → /api/round/turn → engine.planTurn → Claude (structured JSON) → engine.resolveTurn (clamp) → browser</div>
        <div className="mt-1">
          tokens total: in {totalIn} · out {totalOut} · turns {turns.length}
        </div>
      </div>

      <div className="chat-scroll flex-1 space-y-3 overflow-y-auto p-4 font-mono text-[11px]">
        {turns.length === 0 && <p className="text-muted">{t("devEmpty")}</p>}
        {[...turns].reverse().map((x) => {
          const counterChanged = x.clamped.llmCounterOffer !== null && x.clamped.llmCounterOffer !== x.clamped.counterOffer;
          const moodChanged = x.clamped.llmMoodDelta !== null && x.clamped.llmMoodDelta !== x.clamped.moodDelta;
          return (
            <section key={x.turn} className="border-2 border-white/10 bg-[var(--navy-800)] p-3">
              <div className="mb-2 flex justify-between">
                <span className="pixel text-[0.55rem] text-cyan">TURN {x.turn}</span>
                <span className="text-muted">
                  {x.model} · {x.latencyMs}ms{x.attempts > 1 ? ` · ${x.attempts} attempts` : ""}
                </span>
              </div>
              <Row k="decision" v={decisionSummary(x.decision)} />
              <Row k="player offer" v={x.playerOffer !== null ? formatRupiah(x.playerOffer) : "—"} />
              <Row k="dynamicFloor (secret)" v={formatRupiah(x.dynamicFloor)} warn />
              <Row k="max concession" v={formatRupiah(x.maxStep)} />
              <Row
                k="counter_offer"
                v={`${x.clamped.llmCounterOffer !== null ? formatRupiah(x.clamped.llmCounterOffer) : "—"} → ${formatRupiah(x.clamped.counterOffer)}${counterChanged ? " (clamped)" : ""}`}
                warn={counterChanged}
              />
              <Row k="mood_delta" v={`${x.clamped.llmMoodDelta ?? "—"} → ${x.clamped.moodDelta}${moodChanged ? " (clamped)" : ""}`} warn={moodChanged} />
              <Row k="mood / patience" v={`${x.mood} / ${x.patience}`} />
              <Row k="tactics" v={x.tactics.join(", ") || "—"} />
              <Row
                k="offer quality"
                v={x.quality === "normal" ? "normal" : `${x.quality.toUpperCase()}: ${x.qualityReasons.join(", ")}`}
                warn={x.quality !== "normal"}
              />
              <Row k="tokens" v={x.usage ? `in ${x.usage.input_tokens} · out ${x.usage.output_tokens}` : "—"} />
              {(x.usedFallback || x.replyRejected || x.error) && (
                <Row k="fallback" v={[x.replyRejected && "reply rejected (quoted a price below range)", x.usedFallback && "fallback line", x.error].filter(Boolean).join(" · ")} warn />
              )}
              <details className="mt-2">
                <summary className="cursor-pointer text-cyan">raw JSON from Claude</summary>
                <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap break-words bg-black/40 p-2 text-[10px] text-green-200">
                  {JSON.stringify(x.rawLlm, null, 2)}
                </pre>
              </details>
            </section>
          );
        })}
      </div>
    </aside>
  );
}
