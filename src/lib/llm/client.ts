import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";

/**
 * Mock mode lets you play the game without an API key (the seller uses canned lines
 * and picks the middle of the allowed range). On when LLM_MOCK=1, or when no
 * ANTHROPIC_API_KEY is set and LLM_MOCK isn't explicitly "0".
 */
export function isMockMode(): boolean {
  if (process.env.LLM_MOCK === "1") return true;
  if (process.env.LLM_MOCK === "0") return false;
  return !process.env.ANTHROPIC_API_KEY;
}

let client: Anthropic | null = null;
export function getClient(): Anthropic {
  // maxRetries: 1 keeps chat latency bounded; we have our own in-character fallback.
  client ??= new Anthropic({ maxRetries: 1, timeout: 20_000 });
  return client;
}

/**
 * Seller replies are short and latency matters, so we turn thinking off on Haiku
 * (allowed at effort ≤ high). Other current models reject disabled thinking, so we
 * leave it at the default there and rely on low effort.
 */
export function sellerThinkingConfig(): { thinking?: { type: "disabled" } } {
  return MODEL.startsWith("claude-haiku") ? { thinking: { type: "disabled" } } : {};
}

export function describeError(err: unknown): string {
  if (err instanceof Anthropic.RateLimitError) return "rate_limited";
  if (err instanceof Anthropic.AuthenticationError) return "auth_error";
  if (err instanceof Anthropic.APIConnectionError) return "connection_error";
  if (err instanceof Anthropic.APIError) return `api_error_${err.status ?? "unknown"}`;
  return "unknown_error";
}
