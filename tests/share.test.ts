import { describe, expect, it } from "vitest";
import { createRound } from "@/lib/engine/engine";
import { scoreRound } from "@/lib/engine/scoring";
import { buSiti } from "@/lib/sellers/bu-siti";
import { makeShareToken, readShareToken } from "@/lib/share";
import { spriteSvg } from "@/lib/sprites";
import { withState } from "./helpers";

describe("share tokens", () => {
  const result = scoreRound(withState(createRound(buSiti), { status: "deal", finalPrice: 195_000, turn: 8 }), buSiti);

  it("round-trips a scored result", () => {
    const token = makeShareToken("bu-siti", result);
    expect(readShareToken(token)).toMatchObject({ s: "bu-siti", o: "deal", g: "S", e: 195_000, c: 91 });
  });

  it("rejects a tampered result (no hand-made S cards)", () => {
    const token = makeShareToken("bu-siti", { ...result, grade: "D", discountCaptured: 0.1 });
    const [data, sig] = token.split(".");
    const forged = JSON.parse(Buffer.from(data, "base64url").toString());
    forged.g = "S";
    const forgedToken = `${Buffer.from(JSON.stringify(forged)).toString("base64url")}.${sig}`;
    expect(readShareToken(forgedToken)).toBeNull();
    expect(readShareToken("garbage")).toBeNull();
    expect(readShareToken(null)).toBeNull();
  });
});

describe("sprite SVG for the share card", () => {
  it("renders a 16×16 SVG", () => {
    const svg = spriteSvg("ci-novi", "happy", 256);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('viewBox="0 0 16 16"');
    expect(svg.match(/<rect/g)!.length).toBeGreaterThan(150);
  });
});
