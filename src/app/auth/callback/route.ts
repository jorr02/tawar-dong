import { NextResponse } from "next/server";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /auth/callback?code=… → finish the Google sign-in and go to Mode Juragan.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!juraganConfigured() || !code) return NextResponse.redirect(`${url.origin}/juragan?login=failed`, { headers: NO_STORE });
  const supabase = await userClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  return NextResponse.redirect(`${url.origin}/juragan${error ? "?login=failed" : ""}`, { headers: NO_STORE });
}
