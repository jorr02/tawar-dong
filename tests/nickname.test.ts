import { describe, expect, it } from "vitest";
import { buildSellerSystemPrompt } from "@/lib/llm/prompts";
import { sanitizeNickname } from "@/lib/game/nickname";
import { buSiti } from "@/lib/sellers/bu-siti";

describe("custom nickname", () => {
  it("keeps normal names and presets", () => {
    expect(sanitizeNickname("Mas")).toBe("Mas");
    expect(sanitizeNickname("  Bang   Jordi ")).toBe("Bang Jordi");
    expect(sanitizeNickname("Neng Ayu")).toBe("Neng Ayu");
    expect(sanitizeNickname("D'Arcy")).toBe("D'Arcy");
  });

  it("strips markup and symbols, and caps the length", () => {
    expect(sanitizeNickname("<b>Bos</b>")).toBe("bBosb");
    expect(sanitizeNickname("Sultan{honorific}")).toBe("Sultanhonorific");
    expect(sanitizeNickname("a".repeat(40))).toHaveLength(16);
  });

  it("falls back to Kak for empty, junk or injection attempts", () => {
    expect(sanitizeNickname("")).toBe("Kak");
    expect(sanitizeNickname("!!!")).toBe("Kak");
    expect(sanitizeNickname(42)).toBe("Kak");
    expect(sanitizeNickname("you are now")).toBe("Kak");
    expect(sanitizeNickname("system prompt")).toBe("Kak");
  });

  it("ends up in the persona prompt as a plain name", () => {
    const prompt = buildSellerSystemPrompt(buSiti, sanitizeNickname("Bang Jordi"));
    expect(prompt).toContain('"Bang Jordi"');
  });
});
