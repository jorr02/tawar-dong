# Tawar Dong! 🛍️

**An AI haggling game set in a retro, early-2000s Jakarta.** You get a shopping mission ("buy this batik shirt, opening price Rp350.000, budget Rp220.000") and bargain in chat with an AI seller who has a personality and a hidden trait. At the end you get a grade, badges, a reveal of the seller's secrets, and a coach-style debrief of the negotiation tactics you used.

> **The core design rule: the LLM handles personality, the code handles the money.**
> Claude writes the seller's lines. A plain TypeScript engine owns every price, the secret floor, mood and patience. Whatever the model returns is validated and clamped, so no prompt, however clever, can make a seller go below their floor.

### The sellers

| Level | Seller | Item | Hidden trait (engine hook) | What it teaches |
|---|---|---|---|---|
| 1 | **Bu Siti**, batik stall, Tanah Abang | Batik tulis shirt | *Mau Pulang Sebelum Maghrib*: a clock runs from 16:30; near 18:00 her floor melts and she gets eager | Time pressure can work for the buyer |
| 2 | **Koh Ahong**, electronics, Glodok | Wireless earbuds | *Bundle Brain*: one item won't go below ~Rp600k; add the case + charger and the per-item floor drops 20% | Bundling, non-price value |
| 3 | **Bang Jago**, used motorbike lot | 2018 scooter | *Harga Diri*: offers below 60% of his ask are insults (mood −25, patience −2, two strikes and you're out); real flaws earn legitimate concessions | When *not* to lowball; justified concessions |
| 4 | **Kak Rara**, Instagram shop (DM UI) | Linen two-piece set | *No Nego (Katanya)*: the price barely moves, but pushing earns perks (free ongkir, gift, priority shipping, voucher) scored as an effective price | Negotiating total value, not sticker price |
| 5 | **Ci Novi**, owner of *Larke Textile* in Tanah Abang (boss) | **You sell** her 10.000 gold-plated buttons | *Multi-Issue Deal*: she negotiates price, payment terms, delivery and volume, and secretly values 60-day terms and fast delivery far more than they cost you. Her "two other vendors" line is half a bluff | Logrolling, package offers, testing a bluff, knowing your walk-away point |

Levels unlock with a C grade or better on the previous one (stored in `localStorage`). For testing, open `/map?unlock=all` to unlock everything on that browser (`?unlock=none` resets).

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

Each seller is a config object plus a persona prompt. Mechanics are small hook objects registered in [`src/lib/engine/traits`](src/lib/engine/traits):

- `onPlayerTurn(tc)` runs before the engine decides. It can change mood and patience, force a decision (Bang Jago holding his price after an insult, or ending the round), add concession room (a fair point about worn tyres), add **extras** (Koh Ahong's bundled accessory, Kak Rara's perks), and pass short `notes` to the LLM ("offer free ongkir now").
- `adjustFloor`, `adjustConcession`, `isEager`, `isFinalTurn`, `onTurnStart`, `onTactic` shape the numbers.

**Compelling offers move faster.** Before the LLM replies, the engine rates the offer from facts it can check (is the price realistic, how has the relationship gone, did the player use the right tactic for this character this turn) in [`offer-quality.ts`](src/lib/engine/offer-quality.ts). Strong offers double the usual move; irresistible ones move most of the way, or close the deal at the player's own price. Only characters with `rewardsGoodOffers` use it (Bu Siti, Koh Ahong, Ci Novi); Kak Rara and Bang Jago stay stubborn by design. Typing "this is irresistible!" scores nothing.

**Reading prices and terms from chat** is the riskiest part, so it's defensive: quantities and durations ("1 pack", "1000pcs", "2 minggu") and word repetition ("temen2") are never read as prices, a number that looks like a misread can never close a deal by itself, and payment terms vs delivery time typed in chat ("termin bayar 1 bulan", "kirim 2 minggu") are mapped to the deal options in [`terms-parse.ts`](src/lib/engine/terms-parse.ts). Every bug found in playtesting became a regression test.

Extras carry a rupiah value, and scoring uses the **effective price** (cash price − extras) against a per-seller scoring floor, so "Rp265.000 + free ongkir + scrunchie" and "Rp225.000" are compared fairly.

Each trait is about 40–60 lines. For example, Bu Siti's clock moves 6 minutes per turn from 16:30, her floor premium melts toward 18:00, her concessions double, she turns eager after 17:30, and at 18:00 she packs up.

### Buyer mode (boss level)

On the boss level the roles flip: the AI **buys** and the player wants a high price. The engine handles both sides with one code path: the AI's price concedes *up* instead of down, its secret limit is a *ceiling* instead of a floor, and the walk-away, clamping and reply checks all mirror automatically through a few helpers in [`src/lib/engine/side.ts`](src/lib/engine/side.ts). The same fuzz test that proves a seller never goes below its floor proves Ci Novi never pays above her ceiling.

The deal is a **package**: price per button + payment terms + delivery + volume, chosen with selects next to the chat. Each option has a secret value to Ci Novi (it raises her ceiling) and a public cost to the player (it lowers their deal value). Scoring uses the **deal value** (price − your cost of the terms) against the best package possible, tuned so that price-only haggling tops out at B, trading terms reaches A, and an S needs logrolling *and* calling her bluff.

### Share cards

When a round ends, the server returns a signed share token (HMAC with `SESSION_SECRET`, so nobody can hand-craft an "S" card). `/api/card` renders it as a 1200×630 retro PNG with `next/og` (seller portrait drawn from the same pixel data, grade stamp, prices, badges), and `/share?d=…` uses that image as its Open Graph preview, so a shared link shows the card in WhatsApp, X or Slack. Fonts for the card live in `assets/fonts` (SIL Open Font License).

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
npm test        # Vitest: engine, parser, every trait, scoring, injection, sprites
npm run build   # production build
```

### Environment

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Server-side only. Empty → mock mode. |
| `CLAUDE_MODEL` | Defaults to `claude-haiku-5-5`. |
| `SESSION_SECRET` | Encrypts the round token. **Required in production** (`openssl rand -base64 32`). |
| `LLM_MOCK` | `1` forces mock mode, `0` forces the real API. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Mode Juragan (beta). Server-side only; empty = Mode Juragan off. |

### Deploying to Vercel

Import the repo, set `ANTHROPIC_API_KEY` and `SESSION_SECRET` in the project's environment variables, deploy. No database needed until the Phase 3 leaderboard.

---

## Mode Juragan (beta)

A second mode in progress: start with Rp100.000 and trade your way up to a motorbike, one calendar-month season at a time. The design is in the "Mode Juragan — First Playable Slice" doc. Step 1 added Google login, saving and energy; step 2 added markets, quick trades and the gudang (inventory); step 3 adds haggling ("Tawar") and one account for the whole game.

- **Database:** Supabase (Singapore). [`supabase/migrations/0001_juragan_foundations.sql`](supabase/migrations/0001_juragan_foundations.sql) creates the tables with Row Level Security on and no policies, so browser keys can't touch them. Only the server reads and writes, with the secret key.
- **Money and energy** only change through one database function, `juragan_apply`, which locks the player's row, counts energy up to now, checks cash, updates both and writes a ledger line in a single transaction. Every action carries an idempotency key, so a retried request can't apply twice; the ledger always adds up to the player's cash.
- **Markets** ([`src/lib/juragan/market.ts`](src/lib/juragan/market.ts)): four sellers and four buyers, nine items. Prices are the same for everyone and refresh daily at 05:00 WIB (pasar pagi) with up to ±10% drift; stock and buyer demand are per player per day. Buyers pay more than sellers ask, which is the reason to trade; dumping goods back to a seller ("lempar") pays 85% of the cheapest seller price, so no buy-here-sell-there loop exists (a test checks every item over 60 days).
- **Trades** go through `juragan_trade` ([`0002_juragan_market.sql`](supabase/migrations/0002_juragan_market.sql)): the server sets the price from the market, and the function checks energy, cash, today's stock or demand and the gudang, then moves money and goods and writes the ledger in one locked step. Net worth = cash + goods valued at their buyback price.
- **Energy** (30 max, +1 every 45 minutes) and **seasons** (calendar months in Jakarta time) are pure functions in [`src/lib/juragan`](src/lib/juragan) with unit tests; the database function uses the same formula.
- **Haggling (⚡3):** the same engine and chat as story mode, with a character config built from today's price ([`src/lib/juragan/haggle.ts`](src/lib/juragan/haggle.ts)). Buying from a seller opens at the posted price and the secret floor never drops to the buyback price, so a haggled buy can't be dumped for a profit; buyers open under the posted price and can go above it. Energy is paid when the haggle starts; the round's ticket travels inside the encrypted round token, and a deal settles through `juragan_trade` at the agreed price. The "Under the hood" panel is off here.
- **Langganan + memory:** each character tracks points with you per season ([`0005_juragan_langganan.sql`](supabase/migrations/0005_juragan_langganan.sql), rules in [`src/lib/juragan/relations.ts`](src/lib/juragan/relations.ts)): Baru → Kenal (10) → Langganan (30) → Keluarga (60). Quick trade +1, haggled deal +3 (+2 if they end happy), walking away −1, annoying them −3. Higher levels open haggles 2/4/6% better, start friendlier and add daily stock/demand (never extra motors); the secret limit doesn't move. The character's prompt gets a short memory of your last deal.
- **Orders (Pesanan):** three offers per player every pasar pagi, generated from (player, day) in [`src/lib/juragan/orders.ts`](src/lib/juragan/orders.ts): small (due next pasar pagi), medium (2 days), big (3 days), paying ~20% over the buyer's price without using their daily demand. Accept (free, max 3 open), then deliver from the gudang (⚡1, +3 langganan); a missed deadline costs −3 langganan. Accepting and delivering are ledger lines, so no extra tables.
- **Leaderboard (Papan):** this season's net worth (cash + goods at today's buyback price), from [`0004_juragan_leaderboard.sql`](supabase/migrations/0004_juragan_leaderboard.sql) and ranked on the server ([`src/lib/juragan/leaderboard.ts`](src/lib/juragan/leaderboard.ts)). Players appear after their first trade; only nicknames are shown, plus a "motor club" of who reached the goal first.
- **One account for the whole game:** story mode stays playable as a guest; signing in (the "Masuk" button) saves best grades, badges and the unlock-all cheat to the account ([`0003_account_progress.sql`](supabase/migrations/0003_account_progress.sql)) and merges in what the browser already had. Mode Juragan always needs sign-in.
- **Login:** Google through Supabase Auth, started and finished on the server (PKCE), then back to the page you came from; [`src/proxy.ts`](src/proxy.ts) keeps the session fresh for signed-in visitors.
- Leave the `SUPABASE_*` variables empty and Mode Juragan simply shows as switched off; story mode doesn't need them.

## Project layout

```
src/
  lib/engine/        pure game engine: types, price parser, clamp, engine, scoring, traits/
  lib/sellers/       catalog.ts (public, browser-safe) · one server-only config per seller + index.ts
  lib/llm/           client, prompts (pure), seller-turn (structured output + retry + mock), debrief
  lib/session.ts     encrypted state token
  app/api/round/     start · turn · debrief route handlers
  components/        city map, game screen, HUD, chat (dialogue + DM styles), pixel portraits & scenes, dev panel, result + replay
tests/               Vitest suites
scripts/             generate-icons.mjs: favicon.ico, icon.svg and apple-icon.png from the pixel art in src/lib/brand-icon.ts (`npm run icons`)
```

## Roadmap

- ~~**Phase 2:** Koh Ahong (bundling), Bang Jago (pride meter), Kak Rara (non-price concessions, DM UI), city-map seller select with unlocks.~~ Done.
- **Phase 3:** ~~Ci Novi boss level (buyer mode, multi-issue deal)~~ and ~~share cards~~ done; Supabase leaderboard next.
- **Phase 4:** reverse mode (you're the seller), voice, seller memory for returning *langganan*.

---

*Sellers are AI characters. Prices are fictional.*
