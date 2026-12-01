import { NextResponse } from "next/server";
import { safeNext } from "@/lib/account/next-path";
import { juraganConfigured, userClient } from "@/lib/juragan/supabase";

// POST /auth/signout (form field `next`) → end the session and go back to that page.
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const form = await request.formData().catch(() => null);
  const next = safeNext(typeof form?.get("next") === "string" ? (form.get("next") as string) : null);
  if (juraganConfigured()) {
    const supabase = await userClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(`${origin}${next}`, { status: 303, headers: { "Cache-Control": "private, no-store" } });
}
