"use client";

import { useEffect } from "react";

/** The dramatic slow-motion "MAS, MAS! SINI DULU!" moment. Tap to skip. */
export function CallbackFx({ text, onDone }: { text: string; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 2000);
    return () => window.clearTimeout(id);
  }, [onDone]);

  return (
    <button
      type="button"
      onClick={onDone}
      className="anim-tilt fixed inset-0 z-40 flex items-center justify-center bg-[rgba(42,15,77,0.55)] backdrop-saturate-150"
      aria-label={text}
    >
      <span className="display-slant anim-shake crt-glow px-4 text-center text-4xl leading-tight text-kunyit sm:text-6xl">{text}</span>
    </button>
  );
}
