import { describe, expect, it } from "vitest";
import { netWorthOf, rankBoard, type BoardRow } from "@/lib/juragan/leaderboard";
import { quickSellValue } from "@/lib/juragan/market";

const day = "2026-12-01";
const row = (id: string, cash: number, extra: Partial<BoardRow> = {}): BoardRow => ({
  playerId: id,
  name: id.toUpperCase(),
  cash,
  goalReachedAt: null,
  inventory: {},
  ...extra,
});

describe("Mode Juragan leaderboard", () => {
  it("values goods at today's buyback price, like the dashboard", () => {
    expect(netWorthOf({ cash: 50_000, inventory: { kaos: 3, nonsense: 9 } }, day)).toBe(50_000 + 3 * quickSellValue(day, "kaos"));
  });

  it("ranks by net worth, shares ranks on ties and marks you", () => {
    const b = rankBoard([row("a", 100_000), row("b", 300_000), row("c", 300_000), row("d", 200_000)], day, "d");
    expect(b.top.map((e) => [e.rank, e.name])).toEqual([
      [1, "B"],
      [1, "C"],
      [3, "D"],
      [4, "A"],
    ]);
    expect(b.top.find((e) => e.you)?.name).toBe("D");
    expect(b.me).toBeNull();
    expect(b.players).toBe(4);
  });

  it("pins your row when you're outside the top list", () => {
    const rows = Array.from({ length: 25 }, (_, i) => row(`p${i}`, 1_000_000 - i * 10_000));
    const b = rankBoard(rows, day, "p24");
    expect(b.top).toHaveLength(20);
    expect(b.me).toMatchObject({ rank: 25, name: "P24", you: true });
  });

  it("lists the motor club by who got there first, without exposing ids", () => {
    const b = rankBoard(
      [
        row("late", 500_000, { goalReachedAt: "2026-12-09T10:00:00Z" }),
        row("early", 200_000, { goalReachedAt: "2026-12-05T10:00:00Z" }),
        row("none", 900_000),
      ],
      day,
      "early",
    );
    expect(b.motorClub.map((m) => m.name)).toEqual(["EARLY", "LATE"]);
    expect(b.motorClub[0].you).toBe(true);
    expect(b.top[2]).toMatchObject({ name: "EARLY", motor: true });
    expect(JSON.stringify(b)).not.toContain("early\"");
  });

  it("is empty when nobody has traded", () => {
    expect(rankBoard([], day, "x")).toEqual({ top: [], me: null, motorClub: [], players: 0 });
  });
});
