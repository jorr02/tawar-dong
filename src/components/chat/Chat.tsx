"use client";

import { useEffect, useRef, useState } from "react";
import { BuSitiPortrait, type Expression } from "@/components/pixel/BuSitiPortrait";
import { sfx } from "@/lib/sfx";

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** Typewriter text, skippable by tap. Instant with reduced motion. */
export function useTypewriter(text: string, animate: boolean, onDone?: () => void) {
  // Each dialogue line is its own component instance, so `text` doesn't change for a given line.
  const [shown, setShown] = useState(() => (animate && !prefersReducedMotion() ? 0 : text.length));
  const done = shown >= text.length;
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (done) return;
    let ticks = 0;
    const id = window.setInterval(() => {
      ticks++;
      if (ticks % 3 === 0) sfx.blip();
      setShown((n) => n + 1);
    }, 22);
    return () => window.clearInterval(id);
  }, [done]);

  useEffect(() => {
    if (done) doneRef.current?.();
  }, [done]);

  return { visible: text.slice(0, shown), done, skip: () => setShown(text.length) };
}

export function SellerLine({
  name,
  text,
  expression,
  animate,
  tag,
  annotation,
  onDone,
}: {
  name: string;
  text: string;
  expression: Expression;
  animate: boolean;
  tag?: string;
  annotation?: React.ReactNode;
  onDone?: () => void;
}) {
  const { visible, done, skip } = useTypewriter(text, animate, onDone);
  return (
    <div className="flex items-end gap-2">
      <div className="shrink-0 border-2 border-navy bg-[var(--navy-700)]">
        <BuSitiPortrait expression={expression} size={40} />
      </div>
      <div className="flex max-w-[85%] flex-col">
      <button
        type="button"
        onClick={skip}
        className="focus-ring pixel-box relative cursor-pointer px-3 pb-2.5 pt-4 text-left"
      >
        <span className="display-slant absolute -top-3 left-2 bg-magenta px-2 py-0.5 text-[0.7rem] text-navy" style={{ textShadow: "none" }}>
          {name}
        </span>
        {tag && <span className="pixel absolute -top-2.5 right-2 bg-kunyit px-1.5 text-[0.5rem] text-navy">{tag}</span>}
        {/* Screen readers get the full text immediately. */}
        <span className="sr-only">{text}</span>
        <span aria-hidden className="font-chat text-[0.95rem] leading-snug text-[var(--text)]">
          {visible}
          {!done && <span className="anim-blink">▌</span>}
        </span>
      </button>
      {annotation}
      </div>
    </div>
  );
}

export function PlayerLine({ text, sub, annotation }: { text: string; sub?: string; annotation?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-end">
      <div className="max-w-[80%] rounded-sm border-2 border-cyan bg-navy/70 px-3 py-2 shadow-[0_0_10px_rgba(63,240,255,0.35)]">
        <p className="font-chat text-[0.95rem] leading-snug text-[var(--text)] whitespace-pre-wrap break-words">{text}</p>
        {sub && <p className="pixel mt-1 text-[0.5rem] text-kunyit">{sub}</p>}
      </div>
      {annotation}
    </div>
  );
}

export function TypingIndicator({ name, label }: { name: string; label: string }) {
  return (
    <div className="pixel flex items-center gap-2 text-[0.55rem] text-muted" role="status">
      <span className="anim-bob">💬</span> {name} {label}
    </div>
  );
}
