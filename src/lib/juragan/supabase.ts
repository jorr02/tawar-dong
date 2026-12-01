import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Two clients, both server-only:
//  * userClient(): the publishable key + the player's auth cookies. Used ONLY for login and to
//    find out who is signed in. It can't read game tables (RLS on, no policies).
//  * adminClient(): the secret key. The only thing that reads or writes game data, after the
//    server has checked who the player is. Never sent to the browser.

type Env = { url: string; publishableKey: string; secretKey: string };

export function juraganEnv(): Env | null {
  const url = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  return url && publishableKey && secretKey ? { url, publishableKey, secretKey } : null;
}

export function juraganConfigured(): boolean {
  return juraganEnv() !== null;
}

export async function userClient(): Promise<SupabaseClient> {
  const env = juraganEnv();
  if (!env) throw new Error("Mode Juragan is not configured");
  const store = await cookies();
  return createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a place that can't set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}

let admin: SupabaseClient | null = null;
export function adminClient(): SupabaseClient {
  const env = juraganEnv();
  if (!env) throw new Error("Mode Juragan is not configured");
  admin ??= createClient(env.url, env.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export type SignedInUser = { id: string; name: string };

/** Who is signed in, verified from the session (not trusted from the browser). */
export async function currentUser(): Promise<SignedInUser | null> {
  const supabase = await userClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const name = [meta.full_name, meta.name, meta.given_name].find((v): v is string => typeof v === "string" && v.length > 0);
  return { id: claims.sub, name: name ?? "Juragan" };
}
