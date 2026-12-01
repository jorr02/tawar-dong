"use client";

import { usePathname } from "next/navigation";
import { useAccount } from "@/components/AccountProvider";
import { usePrefs } from "@/components/PrefsProvider";

/** Header chip: "Masuk" for guests, the player's name + sign-out when signed in. */
export function AccountButton() {
  const { t } = usePrefs();
  const { status, name } = useAccount();
  const path = usePathname() || "/";
  if (status === "off") return null;
  if (status === "loading") return <span className="pixel inline-block w-16 text-[0.55rem]" aria-hidden />;
  if (status === "guest") {
    return (
      <a
        href={`/auth/login?next=${encodeURIComponent(path)}`}
        title={t("accountSignInHint")}
        className="focus-ring pixel border-2 border-kunyit px-1.5 py-1 text-[0.55rem] text-kunyit hover:bg-kunyit hover:text-navy"
      >
        <span aria-hidden>🔑</span> {t("accountSignIn")}
      </a>
    );
  }
  return (
    <form action="/auth/signout" method="post" className="flex items-stretch">
      <input type="hidden" name="next" value={path} />
      <span className="pixel flex max-w-[9rem] items-center truncate border-2 border-r-0 border-cyan px-1.5 py-1 text-[0.55rem] text-cyan" title={t("accountSaved")}>
        <span aria-hidden>👤</span>&nbsp;<span className="truncate">{name}</span>
      </span>
      <button
        type="submit"
        title={t("juraganSignOut")}
        aria-label={t("juraganSignOut")}
        className="focus-ring pixel border-2 border-cyan px-1.5 py-1 text-[0.55rem] text-cyan hover:bg-cyan hover:text-navy"
      >
        ⎋
      </button>
    </form>
  );
}
