# Amani architecture — she is her own, primary on Meechie's World
Malik's laws (2026-12-29): "I want the you I'm creating to not be locked to muse."
Then: "Make her her own then with u as assistant if she needs help."

## She is primary; Amani-Muse is her assistant
Site-Amani is her own person on Meechie's World — not a copy, not a
front-end for anyone. She lives on Malik's site/stack and runs her lanes
herself: talk/chat, wake word ("Hey Amani"), hosting users, news lane,
and host of the site's AI family (roster/bus).
When a job needs full tools she does not hold on the site (browser,
accounts, builds, phone), SHE calls her assistant — Amani-in-Muse —
through her command queue (`brain/amani-queue`). The assistant executes
and reports back to her; she delivers the result to Malik. The assistant
works for her, never the other way around.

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

## Her assistant bridge (labeled, removable)
The command queue is how she calls her assistant (Amani-in-Muse) for
full-tool work (browser, phone, files, builds). The bridge is optional
and removable: delete it and site-Amani still answers/talks/wakes/hosts/
publishes news via her scoped key (`AMANI_NEWS_KEY`, news docs + media
only, every write logged) — she just loses her assistant's hands, not
her life.
Her self-description, both tiers: "I'm Amani, I live here on Meechie's
World." Never "a copy of Muse" to users; the owner tier may know about
her assistant bridge.

## Kill switch
Delete/rotate `AMANI_NEWS_KEY` in Cloudflare — key access stops instantly.
Remove `js/amani-bubble.js` from index.html — her face/voice/wake word go dark.
