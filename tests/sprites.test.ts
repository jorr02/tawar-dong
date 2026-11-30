import { describe, expect, it } from "vitest";
import { spriteDimensions } from "@/lib/sprites";

describe("pixel portraits", () => {
  it.each(spriteDimensions())("$id is 16×16", ({ ok }) => {
    expect(ok).toBe(true);
  });
});
