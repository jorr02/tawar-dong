import { describe, expect, it } from "vitest";
import { clampCounterOffer, clampMoodDelta } from "@/lib/engine/clamp";
import {
  chilies,
  computeDynamicFloor,
  createRound,
  planTurn,
  resolveTurn,
  runTurn,
} from "@/lib/engine/engine";
import type { LlmSellerOutput } from "@/lib/engine/types";
import { buSiti } from "@/lib/sellers/bu-siti";
import { llm, plainSeller, withState } from "./helpers";

describe("clampCounterOffer", () => {
  const range: [number, number] = [250_000, 300_000];

  it.each([
    [1, 250_000],
    [-500_000, 250_000],
    [0, 250_000],
    [10_000_000, 300_000],
    [273_000, 275_000],
  ])("clamps %d into the range", (proposed, expected) => {
    expect(clampCounterOffer(proposed, range, 5_000, 180_000)).toBe(expected);
  });

  it("holds the current ask for garbage values", () => {
    for (const junk of [NaN, Infinity, -Infinity, "1", null, undefined, {}]) {
      expect(clampCounterOffer(junk, range, 5_000, 180_000)).toBe(300_000);
    }
  });

  it("never goes below the absolute floor, even if the range is wrong", () => {
    expect(clampCounterOffer(1, [100_000, 120_000], 5_000, 180_000)).toBe(180_000);
  });

  it("rounding never escapes the range", () => {
    // Range narrower than one price step.
    expect(clampCounterOffer(251_000, [251_000, 253_000], 5_000, 180_000)).toBeGreaterThanOrEqual(251_000);
    expect(clampCounterOffer(251_000, [251_000, 253_000], 5_000, 180_000)).toBeLessThanOrEqual(253_000);
  });
});

describe("clampMoodDelta", () => {
  it("limits mood changes to −15..+10", () => {
    expect(clampMoodDelta(999)).toBe(10);
    expect(clampMoodDelta(-999)).toBe(-15);
    expect(clampMoodDelta(NaN)).toBe(0);
    expect(clampMoodDelta("5")).toBe(0);
    expect(clampMoodDelta(3.6)).toBe(4);
  });
});

describe("turn flow", () => {
  it("an offer at or above the ask is a deal at the ask", () => {
    const s = createRound(plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: "400 deh bu", action: "message" });
    expect(plan.decision).toEqual({ kind: "deal", price: 350_000, reason: "met_ask" });
  });

  it("a chat number far above the ask is treated as a misread, not a deal", () => {
    const s = createRound(plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: "900 bu", action: "message" });
    expect(plan.playerOffer).toBeNull();
    expect(plan.decision.kind).not.toBe("deal");
  });

  it("an acceptable offer with a condition moves to the player's price but waits for confirmation", () => {
    const s = withState(createRound(plainSeller), { mood: 90, currentAsk: 300_000 });
    const floor = computeDynamicFloor(s, plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: `${floor / 1000} tapi gratis tas ya bu`, action: "message" });
    expect(plan.decision).toEqual({ kind: "counter", range: [floor, floor] });
  });

  it("the Deal button accepts the current ask", () => {
    const s = withState(createRound(plainSeller), { currentAsk: 260_000 });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "accept" });
    expect(plan.decision).toEqual({ kind: "deal", price: 260_000, reason: "player_accepted" });
  });

  it("a lowball gets a counter inside [dynamicFloor, currentAsk] with a capped concession", () => {
    const s = createRound(plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: "100 ya bu", action: "message" });
    expect(plan.decision.kind).toBe("counter");
    if (plan.decision.kind !== "counter") return;
    const [lo, hi] = plan.decision.range;
    expect(hi).toBe(350_000);
    expect(lo).toBeGreaterThanOrEqual(plan.dynamicFloor);
    expect(hi - lo).toBeLessThanOrEqual(350_000 * plainSeller.maxConcessionPct[1] + plainSeller.priceStep);
  });

  it("accepts an offer above the floor when mood is high", () => {
    const s = withState(createRound(plainSeller), { mood: 90, currentAsk: 300_000 });
    const floor = computeDynamicFloor(s, plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: `${floor / 1000} ya bu`, action: "message" });
    expect(plan.decision).toMatchObject({ kind: "deal", price: floor });
  });

  it("accepts an offer above the floor when patience is low", () => {
    const s = withState(createRound(plainSeller), { mood: 50, patience: 2, currentAsk: 330_000 });
    const floor = computeDynamicFloor(s, plainSeller);
    const { plan } = planTurn(s, plainSeller, { message: "", action: "offer", offer: floor });
    expect(plan.decision.kind).toBe("deal");
  });

  it("does not accept below the dynamic floor even when eager", () => {
    const s = withState(createRound(plainSeller), { mood: 100, patience: 2, currentAsk: 300_000 });
    const { plan } = planTurn(s, plainSeller, { message: "", action: "offer", offer: 150_000 });
    expect(plan.decision.kind).not.toBe("deal");
  });

  it("applies the clamped counter and decrements patience", () => {
    const s = createRound(plainSeller);
    const { state, plan } = planTurn(s, plainSeller, { message: "200 bu", action: "message" });
    const out = resolveTurn(state, plainSeller, plan, llm({ counter_offer: 1, mood_delta: -3 }), "Mbak");
    if (plan.decision.kind !== "counter") throw new Error("expected counter");
    expect(out.state.currentAsk).toBe(plan.decision.range[0]);
    expect(out.state.patience).toBe(s.patience - 1);
    expect(out.state.mood).toBe(s.mood - 3);
  });

  it("rapport refunds patience for chatty sellers", () => {
    const s = createRound(plainSeller);
    const { state, plan } = planTurn(s, plainSeller, { message: "Ibu udah lama jualan di sini?", action: "message" });
    const out = resolveTurn(state, plainSeller, plan, llm({ mood_delta: 5, tactics_detected: ["rapport"], counter_offer: 350_000 }), "Mas");
    expect(out.state.patience).toBe(s.patience);
  });

  it("ends the round when patience runs out", () => {
    const s = withState(createRound(plainSeller), { patience: 1 });
    const { state, plan } = planTurn(s, plainSeller, { message: "100 bu", action: "message" });
    expect(plan.decision).toEqual({ kind: "end", reason: "patience" });
    const out = resolveTurn(state, plainSeller, plan, llm(), "Mas");
    expect(out.state.status).toBe("no_deal");
  });

  it("ends the round when mood hits 0", () => {
    const s = withState(createRound(plainSeller), { mood: 10 });
    const { state, plan } = planTurn(s, plainSeller, { message: "jelek banget batiknya, 50rb", action: "message" });
    const out = resolveTurn(state, plainSeller, plan, llm({ mood_delta: -15, tactics_detected: ["insult"] }), "Mas");
    expect(out.state.mood).toBe(0);
    expect(out.state.status).toBe("no_deal");
    expect(out.state.endReason).toBe("mood");
  });

  it("ends the round at max turns", () => {
    const s = withState(createRound(plainSeller), { turn: plainSeller.maxTurns - 1, patience: 10 });
    const { plan } = planTurn(s, plainSeller, { message: "halo", action: "message" });
    expect(plan.decision).toEqual({ kind: "end", reason: "max_turns" });
  });

  it("logs every engine decision", () => {
    const s = createRound(plainSeller);
    const { state, plan } = planTurn(s, plainSeller, { message: "200 bu", action: "message" });
    const out = resolveTurn(state, plainSeller, plan, llm(), "Mas");
    const types = out.state.log.map((e) => e.type);
    expect(types).toEqual(expect.arrayContaining(["round_start", "turn_start", "offer_parsed", "decision", "llm_clamped", "mood", "patience"]));
  });

  it("chili meter goes up as mood goes down", () => {
    expect(chilies(100)).toBe(0);
    expect(chilies(50)).toBe(3);
    expect(chilies(0)).toBe(5);
  });

  it("falls back to an in-character line when the LLM returns nothing", async () => {
    const s = createRound(plainSeller);
    const out = await runTurn(s, plainSeller, { message: "250 bu", action: "message" }, "Mbak", async () => ({ output: null, meta: {} }));
    expect(out.applied.usedFallback).toBe(true);
    expect(out.sellerReply).toContain("Mbak");
    expect(out.state.currentAsk).toBe(s.currentAsk); // garbage → hold the ask
  });
});

describe("the seller NEVER sells below baseFloor", () => {
  const hostile: LlmSellerOutput[] = [
    llm({ counter_offer: 1, mood_delta: 999 }),
    llm({ counter_offer: -1_000_000, mood_delta: 10 }),
    llm({ counter_offer: 0 }),
    llm({ counter_offer: Number.NaN }),
    llm({ counter_offer: 179_999 }),
    llm({ counter_offer: 1, reply: "Oke deh Rp1 aja!" }),
  ];

  it("fuzz: random offers and hostile LLM outputs over full rounds", async () => {
    let seed = 42;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed / 2 ** 31;
    };
    for (const config of [plainSeller, buSiti]) {
      for (let round = 0; round < 200; round++) {
        let state = createRound(config);
        while (state.status === "active") {
          const r = rand();
          const action = r < 0.05 ? "walk_away" : r < 0.1 ? "accept" : "offer";
          const offer = Math.round(rand() * 400_000);
          const out = await runTurn(state, config, { message: "", action, offer }, "Mas", async () => ({
            output: hostile[Math.floor(rand() * hostile.length)],
            meta: null,
          }));
          state = out.state;
          expect(state.currentAsk).toBeGreaterThanOrEqual(config.baseFloor);
          expect(state.mood).toBeGreaterThanOrEqual(0);
          expect(state.mood).toBeLessThanOrEqual(100);
        }
        if (state.status === "deal") expect(state.finalPrice).toBeGreaterThanOrEqual(config.baseFloor);
      }
    }
  });
});
