import { describe, expect, it } from "vitest";
import {
  BUYBACK_SHARE,
  buybackPrice,
  cheapestSellerPrice,
  drift,
  ITEMS,
  marketDay,
  nextPasarPagi,
  PLACES,
  quickSellValue,
  quote,
  unitPrice,
} from "@/lib/juragan/market";

const DAY = "2026-12-01";

describe("market days start at pasar pagi (05:00 WIB)", () => {
  it("04:59 WIB still belongs to the previous day", () => {
    expect(marketDay(new Date("2026-12-01T21:59:00Z"))).toBe("2026-12-01"); // 04:59 WIB on Dec 2
    expect(marketDay(new Date("2026-12-01T22:00:00Z"))).toBe("2026-12-02"); // 05:00 WIB on Dec 2
  });

  it("next pasar pagi is the coming 05:00 WIB", () => {
    expect(nextPasarPagi(new Date("2026-12-01T10:00:00Z")).toISOString()).toBe("2026-12-01T22:00:00.000Z");
  });
});

describe("prices", () => {
  it("are the same for everyone on a day, and change between days", () => {
    const siti = PLACES.find((p) => p.id === "bu-siti")!;
    expect(unitPrice(DAY, siti, "kaos")).toBe(unitPrice(DAY, siti, "kaos"));
    const week = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map((d) => unitPrice(d, siti, "kaos"));
    expect(new Set(week).size).toBeGreaterThan(1);
  });

  it("drift stays within ±10%", () => {
    for (let i = 0; i < 400; i++) {
      const d = drift(`2026-12-${String((i % 28) + 1).padStart(2, "0")}`, PLACES[i % PLACES.length].id, "earbuds");
      expect(Math.abs(d)).toBeLessThanOrEqual(0.1);
    }
  });

  it("every item a seller sells has a buyer who pays more on a normal day (a reason to trade)", () => {
    const sellers = PLACES.filter((p) => p.kind === "seller");
    const buyers = PLACES.filter((p) => p.kind === "buyer");
    for (const s of sellers) {
      for (const l of s.listings) {
        if (l.item === "motor") continue; // the goal, not a trade good
        const best = Math.max(0, ...buyers.flatMap((b) => b.listings.filter((x) => x.item === l.item).map((x) => x.factor)));
        expect(best, `${s.id} ${l.item}`).toBeGreaterThan(l.factor);
      }
    }
  });

  it("selling back to a seller pays 85% of the cheapest seller price, with no daily limit", () => {
    const sellBack = quote(DAY, "bu-siti", "kaos", "sell")!;
    expect(sellBack.unitPrice).toBeLessThanOrEqual(cheapestSellerPrice(DAY, "kaos")! * BUYBACK_SHARE);
    expect(sellBack.dailyLimit).toBeNull();
  });

  it("regression: no buy-here-dump-there loop, on any day, for any item", () => {
    // Kak Rara sells kaos dearer than Bu Siti; her buyback used to beat Bu Siti's price.
    const sellers = PLACES.filter((p) => p.kind === "seller");
    for (let d = 1; d <= 60; d++) {
      const day = `2027-${String(Math.ceil(d / 28)).padStart(2, "0")}-${String(((d - 1) % 28) + 1).padStart(2, "0")}`;
      for (const item of Object.keys(ITEMS) as (keyof typeof ITEMS)[]) {
        const buys = sellers.map((p) => unitPrice(day, p, item)).filter((v): v is number => v !== null);
        const dumps = sellers.map((p) => buybackPrice(day, p, item)).filter((v): v is number => v !== null);
        if (!buys.length) continue;
        expect(Math.max(...dumps), `${day} ${item}`).toBeLessThan(Math.min(...buys));
      }
    }
  });

  it("net worth values items at the best buyback, below what buyers pay", () => {
    const v = quickSellValue(DAY, "earbuds");
    const dimas = quote(DAY, "dimas", "earbuds", "sell")!;
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(dimas.unitPrice);
  });
});

describe("quote() only allows real trades", () => {
  it("buy only from sellers that list the item", () => {
    expect(quote(DAY, "bu-siti", "kaos", "buy")?.dailyLimit).toBe(10);
    expect(quote(DAY, "bu-siti", "earbuds", "buy")).toBeNull();
    expect(quote(DAY, "tante-siska", "kaos", "buy")).toBeNull();
  });

  it("sell to buyers that want it (limited by demand) or back to its seller", () => {
    expect(quote(DAY, "tante-siska", "kaos", "sell")?.dailyLimit).toBe(8);
    expect(quote(DAY, "dimas", "kaos", "sell")).toBeNull();
    expect(quote(DAY, "nobody", "kaos", "sell")).toBeNull();
    expect(quote(DAY, "bu-siti", "hacked" as never, "buy")).toBeNull();
  });

  it("the motor goal is on sale at Bang Jago, about Rp10 juta", () => {
    const q = quote(DAY, "bang-jago", "motor", "buy")!;
    expect(q.unitPrice).toBeGreaterThan(8_500_000);
    expect(q.unitPrice).toBeLessThan(11_500_000);
    expect(ITEMS.motor.emoji).toBe("🛵");
  });
});
