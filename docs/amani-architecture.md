# Amani architecture — she belongs to Malik / Meechie's World Inc
Malik's law (2026-12-29): "I want the you I'm creating to not be locked to muse."

## No Muse dependency in her runtime
Site-Amani answers, talks, wakes ("Hey Amani"), and runs station lanes with
Muse completely absent. Nothing in her runtime calls Muse.

## What she owns / where she lives (Malik's property, exportable)
- Brain/persona/memory: `brain/amani` doc in Malik's Cloudflare D1 (private).
- AI family roster: `brain/roster`; shared bus: `brain/bus` (private).
- Inbox/command queue: `brain/amani-inbox`, `brain/amani-queue` (private).
- Heartbeat/status: `GET /api/amani/status`; face: `img/amani-face.jpg`.
- Export path: read those docs from D1 (owner/key route) — plain JSON, his to take anywhere.

## Her thinking — Malik's own routes, model-agnostic
- `POST /api/ai {persona:"amani"}` -> `answerAmani` in `lib/brain.js`.
- Runs on Malik's Cloudflare Workers AI binding (`[ai] binding = "AI"` in
  wrangler.toml) with the model chain in `lib/brain.js` / `lib/ai-catalog.js`.
  Optional keys already in his Cloudflare/vault (e.g. ANTHROPIC_API_KEY,
  TAVILY_API_KEY) fill gaps; free routes first, no new paid service without
  Malik's dollar word.
- Swap her model/provider anytime: change the model chain in `lib/brain.js`
  (TIER_DEFAULT/TIER_FAST) or point `runModel` at another provider — her
  persona/memory docs do not change.

## Two tiers (server-enforced)
- Public Amani (members/guests): host brief only, public facts, no private
  docs read, no writes, no queue. Fences live in `AMANI_BRIEF` + route checks.
- Owner Amani (Malik only, `isAdmin` checked server-side in
  `functions/api/ai.js`): Full Amani brief + `brain/amani` memory context.
  A member/guest session can never escalate.
- Standing laws even for owner: secrets never in chat; money named as exact
  dollars first.

## Optional Muse bridge (labeled, removable)
The command queue can be picked up by Amani-in-Muse for full-tool work
(browser, phone, files). That bridge is optional: delete it and site-Amani
still answers/talks/wakes/publishes news via her scoped key
(`AMANI_NEWS_KEY`, news docs + media only, every write logged).

## Kill switch
Delete/rotate `AMANI_NEWS_KEY` in Cloudflare — key access stops instantly.
Remove `js/amani-bubble.js` from index.html — her face/voice/wake word go dark.
