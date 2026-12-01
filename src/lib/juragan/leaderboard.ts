// Mode Juragan leaderboard: pure ranking, shared by the server and tests.
// Net worth is cash + goods at today's buyback price (the same number as on the dashboard).
import { ITEMS, quickSellValue, type ItemId } from "./market";

export type BoardRow = {
  playerId: string;
  name: string;
  cash: number;
  goalReachedAt: string | null;
  inventory: Record<string, number>;
};

export type BoardEntry = { rank: number; name: string; netWorth: number; motor: boolean; you: boolean };

export type Leaderboard = {
  top: BoardEntry[];
  /** Your row when you're not in the top list (null if you're in it, or not on the board yet). */
  me: BoardEntry | null;
  /** Everyone who bought the motor this season, first one first. */
  motorClub: { name: string; reachedAt: string; you: boolean }[];
  players: number;
};

export const BOARD_SIZE = 20;

export function netWorthOf(row: Pick<BoardRow, "cash" | "inventory">, day: string): number {
  let goods = 0;
  for (const [item, qty] of Object.entries(row.inventory)) {
    if (item in ITEMS && qty > 0) goods += qty * quickSellValue(day, item as ItemId);
  }
  return row.cash + goods;
}

export function rankBoard(rows: BoardRow[], day: string, userId: string | null, size = BOARD_SIZE): Leaderboard {
  const scored = rows
    .map((r) => ({ r, netWorth: netWorthOf(r, day) }))
    .sort(
      (a, b) =>
        b.netWorth - a.netWorth ||
        // Same net worth: whoever reached the motor first, then by name so the order is stable.
        (a.r.goalReachedAt ?? "~").localeCompare(b.r.goalReachedAt ?? "~") ||
        a.r.name.localeCompare(b.r.name),
    );
  // Equal net worth shares a rank (1, 2, 2, 4).
  const entries: BoardEntry[] = [];
  scored.forEach(({ r, netWorth }, i) => {
    const rank = i > 0 && scored[i - 1].netWorth === netWorth ? entries[i - 1].rank : i + 1;
    entries.push({ rank, name: r.name, netWorth, motor: r.goalReachedAt !== null, you: r.playerId === userId });
  });
  const top = entries.slice(0, size);
  const mine = entries.find((e) => e.you) ?? null;
  const motorClub = rows
    .filter((r) => r.goalReachedAt !== null)
    .sort((a, b) => a.goalReachedAt!.localeCompare(b.goalReachedAt!))
    .map((r) => ({ name: r.name, reachedAt: r.goalReachedAt!, you: r.playerId === userId }));
  return { top, me: mine && !top.includes(mine) ? mine : null, motorClub, players: entries.length };
}
