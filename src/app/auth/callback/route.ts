import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { NEXT_COOKIE, safeNext, withParam } from "@/lib/account/next-path";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /auth/callback?code=… → finish the Google sign-in and go back to where the player started.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const store = await cookies();
  const next = safeNext(store.get(NEXT_COOKIE)?.value);
  store.delete(NEXT_COOKIE);
  if (!juraganConfigured() || !code) return NextResponse.redirect(`${url.origin}${withParam(next, "login", "failed")}`, { headers: NO_STORE });
  const supabase = await userClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(`${url.origin}${error ? withParam(next, "login", "failed") : next}`, { headers: NO_STORE });
}
