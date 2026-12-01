import { describe, expect, it } from "vitest";
import { JURAGAN } from "@/lib/juragan/config";
import { energyNow } from "@/lib/juragan/energy";
import { seasonFor } from "@/lib/juragan/season";

const MIN = 60_000;
const t0 = new Date("2026-12-01T08:00:00Z");
const at = (minutes: number) => new Date(t0.getTime() + minutes * MIN);

describe("energy refills 1 point every 45 minutes, up to 30", () => {
  it("a full tank stays full and has no countdown", () => {
    expect(energyNow(30, t0, at(500))).toEqual({ energy: 30, nextRefillAt: null, anchor: at(500) });
  });

  it("counts whole refills only and keeps partial progress", () => {
    const e = energyNow(10, t0, at(100)); // 100 min = 2 refills + 10 min
    expect(e.energy).toBe(12);
    expect(e.anchor).toEqual(at(90));
    expect(e.nextRefillAt).toEqual(at(135));
  });

  it("caps at the max, and the timer restarts once full", () => {
    expect(energyNow(29, t0, at(500))).toEqual({ energy: 30, nextRefillAt: null, anchor: at(500) });
  });

  it("a full day refills about one tank", () => {
    expect(energyNow(0, t0, at(24 * 60)).energy).toBe(JURAGAN.maxEnergy);
    expect(Math.floor((24 * 3600) / JURAGAN.refillSeconds)).toBe(32);
  });

  it("clock skew never gives negative refills", () => {
    expect(energyNow(5, at(10), t0).energy).toBe(5);
  });
});

describe("seasons follow the calendar month in Jakarta time", () => {
  it("names the season by month", () => {
    expect(seasonFor(new Date("2026-12-15T12:00:00Z")).id).toBe("2026-12");
  });

  it("switches at midnight WIB, not UTC", () => {
    // 2026-12-31 17:30 UTC = 2027-01-01 00:30 WIB → the January season.
    expect(seasonFor(new Date("2026-12-31T17:30:00Z")).id).toBe("2027-01");
    expect(seasonFor(new Date("2026-12-31T16:30:00Z")).id).toBe("2026-12");
  });

  it("starts and ends at midnight WIB", () => {
    const s = seasonFor(new Date("2026-12-15T12:00:00Z"));
    expect(s.startsAt.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(s.endsAt.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("handles the year boundary", () => {
    expect(seasonFor(new Date("2027-01-10T00:00:00Z")).endsAt.toISOString()).toBe("2027-01-31T17:00:00.000Z");
  });
});
