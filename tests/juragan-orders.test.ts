import { describe, expect, it } from "vitest";
import { placeById, unitPrice } from "@/lib/juragan/market";
import { dayStart, orderBoard, orderById, ordersFor, shiftDay } from "@/lib/juragan/orders";

const P = "player-1";
const day = "2026-12-02";

describe("Mode Juragan orders", () => {
  it("gives three offers a day, the same every time, different per player", () => {
    const a = ordersFor(P, day);
    expect(a.map((o) => o.tier)).toEqual(["small", "medium", "big"]);
    expect(ordersFor(P, day)).toEqual(a);
    expect(JSON.stringify(ordersFor("player-2", day))).not.toBe(JSON.stringify(a));
    expect(orderById(P, `${day}-1`)).toEqual(a[1]);
    expect(orderById(P, "nope")).toBeNull();
  });

  it("only asks buyers for things they buy, ~20% over their price, never the motor", () => {
    for (let i = 0; i < 40; i++) {
      const d = shiftDay(day, i);
      for (const o of ordersFor(`p${i}`, d)) {
        const place = placeById(o.place)!;
        expect(place.kind).toBe("buyer");
        expect(o.item).not.toBe("motor");
        const posted = unitPrice(d, place, o.item)!;
        expect(o.unitPrice / posted).toBeGreaterThan(1.15);
        expect(o.unitPrice / posted).toBeLessThan(1.25);
        expect(o.total).toBe(o.unitPrice * o.qty);
        expect(o.qty).toBeGreaterThanOrEqual(1);
        expect(o.qty).toBeLessThanOrEqual(20);
      }
    }
  });

  it("has deadlines at pasar pagi: small 1 day, medium 2, big 3", () => {
    const [s, m, b] = ordersFor(P, day);
    const start = dayStart(day);
    expect(Date.parse(s.dueAt) - start).toBe(86_400_000);
    expect(Date.parse(m.dueAt) - start).toBe(2 * 86_400_000);
    expect(Date.parse(b.dueAt) - start).toBe(3 * 86_400_000);
    expect(new Date(start).toISOString()).toBe("2026-12-01T22:00:00.000Z"); // 05:00 WIB
  });

  it("tracks offered, accepted, delivered and missed orders", () => {
    const yesterday = shiftDay(day, -1);
    const [ys, ym] = ordersFor(P, yesterday);
    const now = new Date(dayStart(day) + 3_600_000); // 06:00 WIB today
    const board = orderBoard(P, day, now, new Set([ys.id, ym.id]), new Set());
    const status = Object.fromEntries(board.map((o) => [o.id, o.status]));
    expect(status[ys.id]).toBe("missed"); // small order from yesterday, due at today's pasar pagi
    expect(status[ym.id]).toBe("accepted"); // medium order, still a day left
    expect(status[`${yesterday}-2`]).toBeUndefined(); // old offer nobody took: gone
    expect(board.filter((o) => o.status === "offered")).toHaveLength(3);
    const after = orderBoard(P, day, now, new Set([ym.id]), new Set([ym.id]));
    expect(after.find((o) => o.id === ym.id)?.status).toBe("delivered");
  });
});
