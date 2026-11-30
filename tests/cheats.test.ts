import { describe, expect, it } from "vitest";
import { cheatFromInput, matchCheat, pushKey } from "@/lib/cheats";

function type(text: string, start = ""): string {
  return [...text].reduce((buf, k) => pushKey(buf, k), start);
}

describe("cheat codes", () => {
  it("hesoyam unlocks all levels", () => {
    expect(matchCheat(type("hesoyam"))).toBe("unlock_all");
  });

  it("works mid-stream and ignores case", () => {
    expect(matchCheat(type("asdfHESOYAM"))).toBe("unlock_all");
  });

  it("non-letter keys don't break or count", () => {
    const buf = ["h", "e", "Shift", "s", "o", "y", "a", "m"].reduce(pushKey, "");
    expect(matchCheat(buf)).toBe("unlock_all");
  });

  it("near misses do nothing", () => {
    expect(matchCheat(type("hesoyan"))).toBeNull();
    expect(matchCheat(type("hesoya"))).toBeNull();
  });

  it("the buffer stays short", () => {
    expect(type("a".repeat(500)).length).toBeLessThanOrEqual(7);
  });

  it("typed prompt accepts the code with spaces or capitals", () => {
    expect(cheatFromInput(" HESO YAM ")).toBe("unlock_all");
    expect(cheatFromInput("hesoyamm")).toBeNull();
  });
});
