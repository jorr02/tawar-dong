// Where to send the player after signing in or out: a path on this site only.
export const NEXT_COOKIE = "td_next";

export function safeNext(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\") || raw.length > 200) return fallback;
  if (raw.startsWith("/auth/") || raw.startsWith("/api/")) return fallback;
  return raw;
}

export function withParam(path: string, key: string, value: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${value}`;
}
