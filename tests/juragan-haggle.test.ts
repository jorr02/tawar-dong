import { describe, expect, it } from "vitest";
import { createRound, planTurn, resolveTurn } from "@/lib/engine/engine";
import { canHaggle, haggleConfig, hagglePrices } from "@/lib/juragan/haggle";
import { PLACES, buybackPrice, quickSellValue, quote, type ItemId } from "@/lib/juragan/market";
import { cleanProgress } from "@/lib/account/store";
import { mergeEntry, mergeProgress } from "@/lib/game/badges";
import { safeNext } from "@/lib/account/next-path";

function days(n: number): string[] {
  const start = Date.parse("2026-12-01T00:00:00Z");
  return Array.from({ length: n }, (_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10));
}

describe("Mode Juragan haggling prices", () => {
  it("only haggles the right way round: buy from sellers, sell to buyers", () => {
    expect(canHaggle("bu-siti", "kaos", "buy")).toBe(true);
    expect(canHaggle("bu-siti", "kaos", "sell")).toBe(false); // that's a "lempar", posted price only
    expect(canHaggle("tante-siska", "kaos", "sell")).toBe(true);
    expect(canHaggle("tante-siska", "kaos", "buy")).toBe(false);
    expect(canHaggle("bu-siti", "helm", "buy")).toBe(false);
  });

  it("a haggled buy can never be dumped back to a seller for a profit (60 days)", () => {
    for (const day of days(60)) {
      for (const place of PLACES.filter((p) => p.kind === "seller")) {
        for (const { item } of place.listings) {
          const p = hagglePrices(day, place.id, item, "buy")!;
          expect(p.limit).toBeLessThanOrEqual(p.opening);
          // The secret floor is above every seller's buyback price for that item today.
          expect(p.limit).toBeGreaterThan(quickSellValue(day, item));
          expect(p.limit).toBeGreaterThan(buybackPrice(day, place, item)!);
        }
      }
    }
  });

  it("buyers open at the market price and can only go up from there", () => {
    for (const day of days(30)) {
      for (const place of PLACES.filter((p) => p.kind === "buyer")) {
        for (const { item } of place.listings) {
          const p = hagglePrices(day, place.id, item, "sell")!;
          expect(p.opening).toBe(p.market);
          expect(p.limit).toBeGreaterThan(p.market * 1.1);
        }
      }
    }
  });

  it("builds a working engine config for every haggle in the market", () => {
    for (const place of PLACES) {
      const side = place.kind === "seller" ? "buy" : "sell";
      for (const { item } of place.listings) {
        const config = haggleConfig({ place: place.id, item: item as ItemId, side, qty: 3, day: "2026-12-01" })!;
        expect(config).not.toBeNull();
        expect(config.side).toBe(side === "buy" ? "sell" : "buy");
        expect(config.personaPrompt).toContain("PER UNIT");
        expect(config.personaPrompt).toContain("quantity is FIXED at 3");
        expect(config.greeting).not.toContain("{item}");
        expect(config.greeting).not.toContain("{price}");
        const state = createRound(config);
        expect(state.currentAsk).toBe(config.openingPrice);
      }
    }
  });

  it("a deal never goes past the secret limit (seller side)", () => {
    const config = haggleConfig({ place: "bu-siti", item: "kaos", side: "buy", qty: 1, day: "2026-12-01" })!;
    let state = createRound(config);
    for (let i = 0; i < 12 && state.status === "active"; i++) {
      const { state: planned, plan } = planTurn(state, config, { message: "", action: "offer", offer: 1_000 });
      state = resolveTurn(planned, config, plan, null, "Kak").state;
    }
    if (state.finalPrice !== null) expect(state.finalPrice).toBeGreaterThanOrEqual(config.baseFloor);
  });
});

describe("account progress", () => {
  it("merges best grade and badges", () => {
    expect(mergeEntry({ bestGrade: "B", badges: ["kilat"] }, { bestGrade: "A", badges: ["respect"] })).toEqual({
      bestGrade: "A",
      badges: ["kilat", "respect"],
    });
    expect(mergeEntry({ bestGrade: "S", badges: [] }, { bestGrade: null, badges: [] }).bestGrade).toBe("S");
    expect(mergeProgress({ "bu-siti": { bestGrade: "C", badges: [] } }, { "koh-ahong": { bestGrade: "D", badges: [] } })).toEqual({
      "bu-siti": { bestGrade: "C", badges: [] },
      "koh-ahong": { bestGrade: "D", badges: [] },
    });
  });

  it("drops unknown levels, grades and badges sent by the browser", () => {
    expect(
      cleanProgress({
        "bu-siti": { bestGrade: "S", badges: ["kilat", "free_money"] },
        "evil-level": { bestGrade: "S", badges: [] },
        "koh-ahong": { bestGrade: "Z", badges: [] },
      }),
    ).toEqual({ "bu-siti": { bestGrade: "S", badges: ["kilat"] } });
    expect(cleanProgress("nope")).toEqual({});
  });

  it("only returns to pages on this site after sign-in", () => {
    expect(safeNext("/map")).toBe("/map");
    expect(safeNext("/juragan?x=1")).toBe("/juragan?x=1");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("/auth/login")).toBe("/");
    expect(safeNext(null, "/juragan")).toBe("/juragan");
  });
});

describe("langganan", () => {
  it("levels up at 10 / 30 / 60 points", async () => {
    const { levelIndex, nextLevelAt } = await import("@/lib/juragan/relations");
    expect([0, 9, 10, 29, 30, 59, 60, 500].map(levelIndex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(nextLevelAt(12)).toBe(30);
    expect(nextLevelAt(70)).toBeNull();
  });

  it("scores haggles: happy deals most, walking out and annoying them cost points", async () => {
    const { haggleOutcome, hagglePoints } = await import("@/lib/juragan/relations");
    expect(hagglePoints(haggleOutcome("deal", "met_ask"), 80)).toBe(5);
    expect(hagglePoints(haggleOutcome("deal", null), 50)).toBe(3);
    expect(hagglePoints(haggleOutcome("no_deal", "walked_away"), 50)).toBe(-1);
    expect(hagglePoints(haggleOutcome("no_deal", "insulted"), 10)).toBe(-3);
    expect(hagglePoints(haggleOutcome("no_deal", "patience"), 10)).toBe(-3);
  });

  it("regulars open better but the secret limit and the no-loop floor don't move", () => {
    for (const day of days(30)) {
      for (const place of PLACES) {
        const side = place.kind === "seller" ? "buy" : "sell";
        for (const { item } of place.listings) {
          const base = hagglePrices(day, place.id, item, side, 0)!;
          const fam = hagglePrices(day, place.id, item, side, 100)!;
          expect(fam.limit).toBe(base.limit);
          if (side === "buy") {
            expect(fam.opening).toBeLessThanOrEqual(base.opening);
            expect(fam.opening).toBeGreaterThanOrEqual(fam.limit);
            expect(fam.limit).toBeGreaterThan(quickSellValue(day, item));
          } else {
            expect(fam.opening).toBeGreaterThanOrEqual(base.opening);
            expect(fam.opening).toBeLessThanOrEqual(fam.limit);
          }
        }
      }
    }
  });

  it("gives extra stock but never extra motors", async () => {
    const { stockBonus } = await import("@/lib/juragan/relations");
    expect(stockBonus(60, "kaos")).toBe(3);
    expect(stockBonus(60, "motor")).toBe(0);
    expect(quote("2026-12-01", "bu-siti", "kaos", "buy", 2)!.dailyLimit).toBe(12);
    expect(quote("2026-12-01", "bu-siti", "kaos", "sell", 2)!.dailyLimit).toBeNull();
  });

  it("puts what the character remembers into the prompt and greeting", async () => {
    const { memoryNote } = await import("@/lib/juragan/relations");
    const memory = memoryNote({
      points: 35,
      deals: 4,
      haggles: 2,
      last: { side: "buy", item: "kaos", qty: 3, price: 28_000, outcome: "deal", at: "2026-12-01T03:00:00Z" },
    });
    expect(memory).toContain("Langganan");
    expect(memory).toContain("4 deals");
    expect(memory).toContain("3 × Kaos sablon");
    const config = haggleConfig({ place: "bu-siti", item: "kaos", side: "buy", qty: 1, day: "2026-12-01", points: 35, memory })!;
    expect(config.personaPrompt).toContain("What you remember");
    expect(config.greeting.startsWith("Wah, langganan saya dateng!")).toBe(true);
    expect(config.startMood).toBe(70);
  });
});
