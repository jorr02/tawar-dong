import { describe, expect, it } from "vitest";
import { createRound, greetingFor, planTurn } from "@/lib/engine/engine";
import { haggleConfig } from "@/lib/juragan/haggle";
import { ITEMS, PLACES, type ItemId } from "@/lib/juragan/market";
import { buildSellerSystemPrompt, buildSellerUserPrompt } from "@/lib/llm/prompts";
import { getSellerConfig } from "@/lib/sellers";
import { buSiti } from "@/lib/sellers/bu-siti";

describe("the player's chosen language", () => {
  it("tells the AI which language to reply in", () => {
    const { state, plan } = planTurn(createRound(buSiti), buSiti, { message: "200?", action: "message" });
    const base = { config: buSiti, state, plan, transcript: [], playerMessage: "200?", honorific: "Kak" };
    expect(buildSellerUserPrompt({ ...base, lang: "en" })).toContain("reply_language: English");
    expect(buildSellerUserPrompt({ ...base, lang: "id" })).toContain("reply_language: Indonesian");
    expect(buildSellerUserPrompt(base)).not.toContain("reply_language");
    expect(buildSellerSystemPrompt(buSiti, "Kak")).toContain("reply_language");
  });

  it("every story seller has an English greeting", () => {
    for (const id of ["bu-siti", "koh-ahong", "bang-jago", "kak-rara", "ci-novi"]) {
      const config = getSellerConfig(id)!;
      expect(config.greetingEn, id).toBeTruthy();
      expect(greetingFor(config, "en")).toBe(config.greetingEn);
      expect(greetingFor(config, "id")).toBe(config.greeting);
    }
  });

  it("Juragan greetings come in English with the English item name", () => {
    for (const place of PLACES) {
      const item = place.listings.find((l) => l.item !== "motor")?.item as ItemId;
      const side = place.kind === "seller" ? "buy" : "sell";
      const config = haggleConfig({ place: place.id, item, side, qty: 1, day: "2026-12-01", points: 35 });
      expect(config, place.id).toBeTruthy();
      {
        if (!config) continue;
        expect(greetingFor(config, "en")).not.toContain("{item}");
        expect(greetingFor(config, "en")).not.toContain("{price}");
        expect(greetingFor(config, "en")).not.toBe(greetingFor(config, "id"));
        expect(greetingFor(config, "en")).toContain(ITEMS[item].name.en.toLowerCase());
      }
    }
  });
});
