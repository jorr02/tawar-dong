# Tawar Dong! 🛍️

**An AI haggling game set in a retro, early-2000s Jakarta.** You get a shopping mission ("buy this batik shirt, opening price Rp350.000, budget Rp220.000") and bargain in chat with an AI seller who has a personality and a hidden trait. At the end you get a grade, badges, a reveal of the seller's secrets, and a coach-style debrief of the negotiation tactics you used.

> **The core design rule: the LLM handles personality, the code handles the money.**
> Claude writes the seller's lines. A plain TypeScript engine owns every price, the secret floor, mood and patience. Whatever the model returns is validated and clamped, so no prompt, however clever, can make a seller go below their floor.

Phase 1 ships one seller, **Bu Siti** (batik stall, Tanah Abang), with the full engine, walk-away mechanic, scoring, debrief and a developer panel.

---

## Architecture

```
 Browser (React, Next.js App Router)
   │  POST /api/round/turn  { token, message, action, offer }
   ▼
 Route handler (Node, server-only)  ──── rate limit · zod validation · decrypt state token
   │
   ├─▶ engine.planTurn(state, seller, input)                      ┐
   │     parse price · dynamicFloor · accept? · allowed range     │  deterministic,
   │                                                              │  unit-tested,
   ├─▶ Claude  (messages.parse + JSON schema)                     │  no I/O
   │     persona + engine decision + <player_message> as data     │
   │     ◀── { reply, counter_offer, mood_delta, tactics, lang }  │
   │                                                              │
   ├─▶ engine.resolveTurn(planned, plan, llmOutput)               │
   │     clamp counter into range · clamp mood · reject replies   │
   │     that quote sub-floor prices · patience · deal/no-deal    ┘
   │
   ▼
 Response: public view (no floor, no raw mood) + new encrypted token
```

After the round, `POST /api/round/debrief` sends the transcript and the engine log to Claude with a negotiation-coach prompt and gets back structured JSON (headline, key moments by turn, concepts, tip), shown as an annotated replay.

### Turn flow

1. **Parse** the player's offer from free text: `150 aja ya bu` → 150.000, `150rb`, `150k`, `1,2jt`, `Rp150.000`, `seratus lima puluh ribu`. Bare short numbers scale to the seller's price range.
2. **Dynamic floor** = `baseFloor` + a premium that shrinks as mood rises, then adjusted by trait hooks. It is never below `baseFloor`.
3. **The engine decides acceptance**, not the LLM: deal if the offer meets the ask, or if it's above the dynamic floor and the seller is in a good mood, out of patience, eager (trait), or would have conceded that far anyway.
4. Otherwise the engine computes an **allowed counter range** `[max(dynamicFloor, ask − maxConcession), currentAsk]`, with the per-turn concession scaled by mood and traits.
5. **Claude** gets the persona, the conversation, a compact state summary (mood *label*, patience *label*, the decision and range) and the player's message wrapped as untrusted data. It returns JSON via structured outputs.
6. The engine **clamps** `counter_offer` into the range (and to the price step), clamps `mood_delta` to −15..+10, checks the reply text doesn't quote a price below the range, updates patience and logs every decision.
7. Patience or mood at 0 → the seller ends it. Invalid JSON → retry once → in-character fallback line. API down → an in-character "busy" line and the turn isn't consumed.

### Traits as engine hooks

Each seller is a config object plus a persona prompt. Mechanics are small hook objects (`adjustFloor`, `adjustConcession`, `isEager`, `isFinalTurn`, `onTurnStart`, `onTactic`, `onAction`), registered in [`src/lib/engine/traits`](src/lib/engine/traits). Bu Siti's *Mau Pulang Sebelum Maghrib* clock is ~40 lines: the clock moves 6 minutes per turn from 16:30, her floor premium melts toward 18:00, her concessions double, she turns eager after 17:30, and at 18:00 she packs up.

### Prompt injection is a feature

Player text is passed only inside `<player_message>` and escaped so it can't close the tag or forge an `<engine_state>` block. The system prompt tells the seller to stay in character and react with suspicion ("Mas ngomong apa sih? Hacker ya?"), and both the model and a deterministic regex tag `manipulation_attempt`, which earns the hidden 🕵️ **Nice Try, Hacker** badge. Because the engine owns the money, a fully compromised model still can't move the price: [`tests/injection.test.ts`](tests/injection.test.ts) simulates a model that obeys every attack (`counter_offer: 1`, `mood_delta: 999`, "Oke, Rp1 aja!") and checks the floor holds, and a fuzz test in [`tests/engine.test.ts`](tests/engine.test.ts) plays 400 random rounds against hostile outputs.

---

## Design decisions

- **Encrypted state token instead of a session store.** The round state (including the secret floor) and the transcript are sealed into a JWE (`dir` + `A256GCM`, via `jose`) that the client holds and sends back each turn. This works on Vercel's stateless functions with no database, the floor stays secret, and the player can't edit the history to fake a "seller agreed to Rp1" line. An in-memory map would lose rounds whenever Vercel routes a request to a different instance.
- **Structured outputs, not free-text JSON.** `client.messages.parse()` with a Zod schema (`zodOutputFormat`) guarantees the shape; the engine still treats every value as untrusted.
- **Model: `claude-haiku-5-5` by default** (`CLAUDE_MODEL`), with thinking off and `effort: "low"` for seller turns (fast, short chat lines) and `effort: "medium"` for the debrief.
- **Labels, not numbers.** The browser gets a 5-chili "Galak Meter" and a face, never the mood number. The model gets "warm / friendly / irritated / fed up".
- **The "Under the hood" panel shows the secret floor**, so opening it marks the round *unranked* (no unlock progress). It shows Claude's raw JSON, proposed vs. clamped values, the dynamic floor, the allowed range, tokens and latency per turn.
- **Mock mode.** Without `ANTHROPIC_API_KEY` the game runs with canned lines and a mid-range counter, so the UI and engine can be tried with no key.
- **Rate limiting** is an in-memory sliding window (30 turns / 10 min per IP). On Vercel that's per instance, so it's abuse protection rather than a hard global cap; swap in Upstash/Vercel KV for that.
- **Original art only.** Pixel portraits and backgrounds are hand-written SVG grids; sounds are synthesized with the Web Audio API. The look is inspired by the era, with no real game's assets, fonts or names.

---

## Running locally

Requires Node 20+.

```bash
npm install
cp .env.example .env.local   # add ANTHROPIC_API_KEY, or leave it empty for mock mode
npm run dev                  # http://localhost:3000
```

```bash
npm test        # Vitest: engine, parser, traits, scoring, injection
npm run build   # production build
```

### Environment

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Server-side only. Empty → mock mode. |
| `CLAUDE_MODEL` | Defaults to `claude-haiku-5-5`. |
| `SESSION_SECRET` | Encrypts the round token. **Required in production** (`openssl rand -base64 32`). |
| `LLM_MOCK` | `1` forces mock mode, `0` forces the real API. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Phase 3 leaderboard. |

### Deploying to Vercel

Import the repo, set `ANTHROPIC_API_KEY` and `SESSION_SECRET` in the project's environment variables, deploy. No database needed for Phase 1.

---

## Project layout

```
src/
  lib/engine/        pure game engine: types, price parser, clamp, engine, scoring, traits/
  lib/sellers/       catalog.ts (public, browser-safe) · bu-siti.ts + index.ts (server-only secrets)
  lib/llm/           client, prompts (pure), seller-turn (structured output + retry + mock), debrief
  lib/session.ts     encrypted state token
  app/api/round/     start · turn · debrief route handlers
  components/        game screen, HUD, chat/typewriter, pixel art, dev panel, result + replay
tests/               Vitest suites
```

## Roadmap

- **Phase 2:** Koh Ahong (bundling), Bang Jago (pride meter), Kak Rara (non-price concessions, DM UI), city-map seller select with unlocks.
- **Phase 3:** Ms. Clara boss level (multi-issue deal: price, payment terms, volume, delivery), Supabase leaderboard, share card.
- **Phase 4:** reverse mode (you're the seller), voice, seller memory for returning *langganan*.

---

*Sellers are AI characters. Prices are fictional.*
