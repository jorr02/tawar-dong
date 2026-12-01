import { NextResponse } from "next/server";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET /auth/login → Google sign-in via Supabase, then back to /auth/callback.
export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  if (!juraganConfigured()) return NextResponse.redirect(`${origin}/juragan`, { headers: NO_STORE });
  const supabase = await userClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) return NextResponse.redirect(`${origin}/juragan?login=failed`, { headers: NO_STORE });
  return NextResponse.redirect(data.url, { headers: NO_STORE });
}
