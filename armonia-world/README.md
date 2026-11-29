# Armonia World — foundation build

A new web-first entry point for Armonia World, separate from the existing public website and Windows desktop application.

## Included
- Responsive black-and-gold application shell.
- Overview, Community Rooms, Avatar Studio, Games Lounge, Broadcast Studio and Settings.
- Armonia stage placeholder with local browser speech synthesis, speech recognition where supported, and mouth movement synchronized to speech playback.
- Local-only room/chat and game-lobby previews.
- Broadcast readiness checklist with no false claim of TikTok connectivity.
- Explicit preview labels: no accounts, cloud AI, multiplayer sync, persistent storage or TikTok broadcast is active yet.

## Existing source assets and engines
The full MwTiklivebot source archive contains:
- `avatar-live2d/`: layered avatar rig, puppet renderer, scene renderer, demo and verification scripts.
- `lipsync.py` and `tests/run_lipsync_tests.py`: existing lip-sync engine/tests.
- `armonia_games.py` and `tests/run_armonia_games_tests.py`: existing Armonia game engine/tests.
- `phone/`: separate PWA companion and Cloudflare proxy prototype.

Next integration work should connect the real Live2D renderer and game engines through a supported web runtime/API rather than replacing them with mock implementations.

## Target architecture
- **Frontend:** this app, eventually served under a path such as `/armonia/` on MeechiesWorldInc.com.
- **Identity and persistence:** Supabase Auth + Postgres for profiles, avatar settings, room membership, moderation and entitlements.
- **Realtime rooms:** Cloudflare Durable Objects for presence, chat fanout and game session state, or Supabase Realtime where appropriate.
- **Asset storage:** Cloudflare R2 for user-approved avatar assets, outfits, room décor and generated media.
- **AI gateway:** company-operated service with per-user quotas, transparent usage and optional BYOK provider connection. Cloudflare hosting does not provide unlimited AI inference.
- **Voice:** browser mic consent, server-side transcription/LLM/TTS routes, audio playback and viseme/phoneme timing to drive the existing avatar rig.
- **Broadcast:** separately scoped adapter for approved TikTok LIVE access / supported encoder workflows. Account eligibility and platform authorization are required.

## Security before launch
- No service-role keys, AI provider keys, OAuth secrets or stream keys in browser code.
- Enforce per-user and per-room authorization server-side.
- Validate upload types, size, ownership and consent.
- Rate-limit AI, chat, voice and uploads.
- Provide account deletion, data export and mic/recording controls.
- Do not claim TikTok connection until official access is approved and tested.

## Deploy status
This foundation is on a feature branch only. It has not been merged, deployed, connected to a production database, or attached to the live domain.
