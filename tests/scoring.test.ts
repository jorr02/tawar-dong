import { describe, expect, it } from "vitest";
import { createRound } from "@/lib/engine/engine";
import { capGrade, discountCaptured, gradeAtLeast, gradeFor, scoreRound } from "@/lib/engine/scoring";
import { buSiti } from "@/lib/sellers/bu-siti";
import { withState } from "./helpers";

describe("grades", () => {
  it.each([
    [1, "S"],
    [0.9, "S"],
    [0.89, "A"],
    [0.75, "A"],
    [0.55, "B"],
    [0.3, "C"],
    [0.29, "D"],
    [0, "D"],
  ] as const)("%d captured → %s", (captured, grade) => {
    expect(gradeFor(captured)).toBe(grade);
  });

  it("capGrade keeps the worse grade", () => {
    expect(capGrade("S", "C")).toBe("C");
    expect(capGrade("D", "C")).toBe("D");
  });

  it("gradeAtLeast", () => {
    expect(gradeAtLeast("B", "C")).toBe(true);
    expect(gradeAtLeast("D", "C")).toBe(false);
    expect(gradeAtLeast(null, "C")).toBe(false);
  });
});

describe("discountCaptured", () => {
  it("is (opening − final) ÷ (opening − floor)", () => {
    expect(discountCaptured(350_000, 180_000, 180_000)).toBe(1);
    expect(discountCaptured(350_000, 350_000, 180_000)).toBe(0);
    expect(discountCaptured(350_000, 265_000, 180_000)).toBeCloseTo(0.5);
  });
});

describe("scoreRound", () => {
  it("scores a deal within budget", () => {
    const s = withState(createRound(buSiti), { status: "deal", finalPrice: 195_000, turn: 8, mood: 60 });
    const r = scoreRound(s, buSiti);
    expect(r.grade).toBe("S");
    expect(r.savings).toBe(155_000);
    expect(r.overBudget).toBe(false);
  });

  it("over budget is capped at C (Deal, tapi boncos)", () => {
    const s = withState(createRound(buSiti), { status: "deal", finalPrice: 240_000, turn: 8 });
    const r = scoreRound(s, buSiti);
    expect(r.overBudget).toBe(true);
    expect(r.grade).toBe("C");
  });

  it("no deal has no grade", () => {
    const s = withState(createRound(buSiti), { status: "no_deal", endReason: "walked_away" });
    expect(scoreRound(s, buSiti).grade).toBeNull();
  });

  it("awards badges", () => {
    const s = withState(createRound(buSiti), {
      status: "deal",
      finalPrice: 200_000,
      turn: 13,
      mood: 85,
      clockMinutes: 17 * 60 + 48,
      flags: { callbackSucceeded: true, injectionAttempted: true },
    });
    expect(scoreRound(s, buSiti).badges.sort()).toEqual(
      ["ditarik_balik", "langganan", "maghrib_hunter", "nice_try_hacker"].sort(),
    );
  });

  it("Kilat for a deal in ≤ 4 turns, but not for one that blows the budget", () => {
    const s = withState(createRound(buSiti), { status: "deal", finalPrice: 215_000, turn: 3, mood: 50 });
    expect(scoreRound(s, buSiti).badges).toContain("kilat");
    const boncos = withState(s, { finalPrice: 300_000 });
    expect(scoreRound(boncos, buSiti).badges).not.toContain("kilat");
  });
});
