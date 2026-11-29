import { describe, expect, it } from "vitest";
import { spriteDimensions } from "@/components/pixel/portraits";

describe("pixel portraits", () => {
  it.each(spriteDimensions())("$id is 16×16", ({ ok }) => {
    expect(ok).toBe(true);
  });
});
