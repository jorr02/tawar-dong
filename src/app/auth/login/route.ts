import { NextResponse } from "next/server";
import { NEXT_COOKIE, safeNext, withParam } from "@/lib/account/next-path";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /auth/login?next=/map → Google sign-in via Supabase, then back to /auth/callback, then to `next`.
// `next` rides in a short-lived cookie so the callback URL stays exactly what Supabase allows.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const next = safeNext(url.searchParams.get("next"));
  if (!juraganConfigured()) return NextResponse.redirect(`${url.origin}${next}`, { headers: NO_STORE });
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${url.origin}/auth/callback` },
  });
  if (error || !data.url) return NextResponse.redirect(`${url.origin}${withParam(next, "login", "failed")}`, { headers: NO_STORE });
  const res = NextResponse.redirect(data.url, { headers: NO_STORE });
  res.cookies.set(NEXT_COOKIE, next, { httpOnly: true, sameSite: "lax", secure: url.protocol === "https:", path: "/", maxAge: 600 });
  return res;
}
