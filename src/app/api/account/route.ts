import { connection } from "next/server";
import { z } from "zod";
import { accountsConfigured, cleanProgress, ensureAccount, loadAccount, mergeProgress } from "@/lib/account/store";
import { currentUser } from "@/lib/juragan/supabase";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "private, no-store" };

// GET  /api/account → who is signed in, plus their saved story progress.
// POST /api/account { progress, unlockAll } → merge this browser's progress into the account.
export async function GET(request: Request) {
  await connection();
  return handle(request, null);
}

const Body = z.object({ progress: z.record(z.string().max(40), z.unknown()).default({}), unlockAll: z.boolean().default(false) });

export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });
  return handle(request, parsed.data);
}

async function handle(request: Request, merge: z.infer<typeof Body> | null) {
  if (!accountsConfigured()) return Response.json({ configured: false }, { headers: NO_STORE });
  if (!rateLimit(`account:${clientIp(request)}`, 200).ok) return Response.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  const user = await currentUser();
  if (!user) return Response.json({ configured: true, signedIn: false }, { headers: NO_STORE });
  try {
    await ensureAccount(user);
    if (merge) await mergeProgress(user.id, cleanProgress(merge.progress), merge.unlockAll);
    const account = await loadAccount(user.id);
    if (!account) return Response.json({ error: "no_account" }, { status: 500, headers: NO_STORE });
    return Response.json({ configured: true, signedIn: true, account }, { headers: NO_STORE });
  } catch (err) {
    console.error("account failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "db_error" }, { status: 500, headers: NO_STORE });
  }
}
