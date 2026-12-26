# RELAX — Complete System Inventory (Phase 19)

| Module | Location | Status | Notes |
| --- | --- | --- | --- |
| Application Shell & UI | `apps/web/`, `packages/ui/`, `packages/design-system/` | Implemented & Verified | Route-level lazy loading (`App.tsx`), strict `#000000`/`#FFFFFF` monochrome tokens |
| Audio Engine & Player Core | `packages/audio-engine/`, `packages/player-core/` | Implemented & Verified | Single authoritative `playbackController`, Web Audio DSP pipeline |
| Local Music & Offline | `packages/local-music/`, `packages/offline-core/`, `backend/app/api/v1/downloads.py` | Implemented & Verified | IndexedDB, ID3v2/FLAC/WAV, SHA-256 verification, Guest Mode independent |
| Streaming, Discovery, Search, Library | `packages/provider-sdk/`, `backend/app/api/v1/{streaming,discovery,search,library}.py` | Implemented & Verified | Audius & Internet Archive live adapters; SQLite/PostgreSQL compatible |
| Auth, Social, Lyrics, Recommendations | `backend/app/modules/{auth,social,lyrics,recommendations}/`, `packages/{social,lyrics,recommendation}-core/` | Implemented & Verified | Argon2id, HttpOnly sessions, SSRF/XXE-safe RSS, hybrid ranking |
| Spoken Audio, Sync & Connect | `packages/{spoken-audio,sync}-core/`, `backend/app/api/v1/{spoken_audio,sync}.py` | Implemented & Verified | RSS/OPML, chapters, outbox, conflict resolution, pairing, handoff |
| Native Platform Abstraction | `packages/platform-core/`, `apps/desktop/src-tauri/`, `apps/mobile/` | Implemented (Native binary builds blocked locally) | Shared JS/TS tested; Rust/Android/iOS toolchains not installed locally |
