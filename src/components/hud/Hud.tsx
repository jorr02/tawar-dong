"use client";

import { formatRupiah } from "@/lib/engine/price-parse";
import { formatClock } from "@/lib/format";

/** Money counter that "ticks" when the value changes. */
export function MoneyCounter({ label, value, tone = "kunyit" }: { label: string; value: number; tone?: "kunyit" | "cyan" }) {
  return (
    <div className="leading-tight">
      <div className="pixel text-[0.55rem] text-muted">{label}</div>
      <div key={value} className={`pixel anim-tick text-[0.72rem] sm:text-sm ${tone === "kunyit" ? "money-glow" : "neon-text"}`}>
        {formatRupiah(value)}
      </div>
    </div>
  );
}

/** Galak Meter: 5 chilies, more lit = more annoyed. */
export function GalakMeter({ chilies, label }: { chilies: number; label: string }) {
  return (
    <div className="leading-tight text-right" role="img" aria-label={`${label}: ${chilies}/5`}>
      <div className="pixel text-[0.55rem] text-muted">{label}</div>
      <div className="flex gap-0.5 text-sm sm:text-lg" aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={i < chilies ? "" : "opacity-20 grayscale"}>
            🌶️
          </span>
        ))}
      </div>
    </div>
  );
}

/** Bu Siti's maghrib clock: a pixel sun sinking toward the horizon. */
export function MaghribSun({ clockMinutes }: { clockMinutes: number }) {
  const t = Math.min(1, Math.max(0, (clockMinutes - 990) / 90));
  const y = Math.round(2 + t * 9);
  const late = clockMinutes >= 17 * 60 + 30;
  return (
    <div className="flex items-center gap-1.5" aria-label={`Jam ${formatClock(clockMinutes)}`}>
      <svg viewBox="0 0 16 12" width={32} height={24} className="pixelated" aria-hidden>
        <rect width={16} height={12} fill="#2a0f4d" />
        <rect y={6} width={16} height={3} fill="#c22a87" />
        <rect x={6} y={y} width={4} height={4} fill={late ? "#ff7a52" : "#ffe680"} />
        <rect x={5} y={y + 1} width={6} height={2} fill={late ? "#ff7a52" : "#ffe680"} />
        <rect y={9} width={16} height={3} fill="#1a1033" />
      </svg>
      <span className={`pixel text-[0.6rem] ${late ? "text-[var(--sunset-orange)] anim-blink" : "text-kunyit"}`}>
        {formatClock(clockMinutes)}
      </span>
    </div>
  );
}

/** Segmented patience bar. */
export function PatienceBar({ patience, max, label }: { patience: number; max: number; label: string }) {
  return (
    <div className="w-full" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={patience}>
      <div className="flex gap-[2px]">
        {Array.from({ length: max }, (_, i) => (
          <div
            key={i}
            className="h-2 flex-1 border border-navy"
            style={{
              background: i < patience ? (patience <= 2 ? "var(--danger)" : patience <= 4 ? "var(--sunset-orange)" : "var(--neon-green)") : "var(--navy-700)",
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function Toggle({ on, onClick, label, icon }: { on: boolean; onClick: () => void; label: string; icon: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={label}
      className={`focus-ring pixel border-2 px-1.5 py-1 text-[0.55rem] ${on ? "border-cyan text-cyan" : "border-muted/40 text-muted"}`}
    >
      <span aria-hidden>{icon}</span> <span className="hidden sm:inline">{label}</span>
      <span className="sr-only sm:hidden">{label}</span>
    </button>
  );
}
