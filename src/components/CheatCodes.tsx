"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefs } from "@/components/PrefsProvider";
import { useAccount } from "@/components/AccountProvider";
import {
  CHEAT_UNLOCKED_EVENT,
  cheatFromInput,
  matchCheat,
  OPEN_CHEAT_PROMPT_EVENT,
  pushKey,
  type CheatId,
} from "@/lib/cheats";
import { sfx } from "@/lib/sfx";

/** True when the user is typing into a field (the chat box, the cheat prompt…). */
function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/**
 * Global, invisible listener for cheat codes. Mounted once in the root layout.
 * Type a code anywhere (outside text fields), or open the prompt from the hidden
 * spot on the city map (tap the monument five times) on phones.
 */
export function CheatCodes() {
  const { t } = usePrefs();
  const { unlockEverything } = useAccount();
  const buffer = useRef("");
  const [toast, setToast] = useState<string | null>(null);
  const [prompt, setPrompt] = useState(false);
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(false);

  const activate = useCallback(
    (id: CheatId) => {
      if (id === "unlock_all") {
        unlockEverything();
        window.dispatchEvent(new Event(CHEAT_UNLOCKED_EVENT));
        sfx.jingle();
        setToast(t("cheatUnlockAll"));
        window.setTimeout(() => setToast(null), 2800);
      }
    },
    [t, unlockEverything],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      buffer.current = pushKey(buffer.current, e.key);
      const id = matchCheat(buffer.current);
      if (id) {
        buffer.current = "";
        activate(id);
      }
    }
    function onOpen() {
      setValue("");
      setWrong(false);
      setPrompt(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_CHEAT_PROMPT_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_CHEAT_PROMPT_EVENT, onOpen);
    };
  }, [activate]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const id = cheatFromInput(value);
    if (id) {
      setPrompt(false);
      activate(id);
    } else {
      setWrong(true);
      sfx.fail();
    }
  }

  return (
    <>
      {prompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(11,8,32,0.75)] px-4" role="dialog" aria-label="Cheat">
          <form onSubmit={submit} className="pixel-box w-full max-w-xs space-y-3 p-4">
            <label htmlFor="cheat" className="pixel block text-[0.6rem] text-kunyit">
              {t("cheatPrompt")}
            </label>
            <input
              id="cheat"
              value={value}
              onChange={(e) => {
                setValue(e.target.value.slice(0, 30));
                setWrong(false);
              }}
              autoFocus
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className={`focus-ring pixel w-full border-2 bg-navy px-2 py-2 text-xs uppercase text-[var(--neon-green)] ${wrong ? "anim-shake border-[var(--danger)]" : "border-cyan"}`}
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setPrompt(false)} className="btn-arcade flex-1 bg-[var(--navy-700)] text-[var(--text)]">
                ✕
              </button>
              <button type="submit" className="btn-arcade flex-1 bg-kunyit text-navy">
                OK
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-16 z-[70] flex justify-center px-4" role="status" aria-live="assertive">
          <div className="anim-pop border-4 border-navy bg-[rgba(11,8,32,0.9)] px-5 py-3 text-center">
            <div className="display-slant crt-glow text-2xl text-kunyit sm:text-3xl">{t("cheatActivated")}</div>
            <div className="pixel mt-2 text-[0.55rem] text-[var(--neon-green)]">{toast}</div>
          </div>
        </div>
      )}
    </>
  );
}
