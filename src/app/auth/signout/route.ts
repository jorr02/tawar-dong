import { NextResponse } from "next/server";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

// POST /auth/signout → end the session and go back to Mode Juragan.
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  if (juraganConfigured()) {
    const supabase = await userClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${origin}/juragan`, { status: 303, headers: { "Cache-Control": "private, no-store" } });
}
