# RELAX — Lyrics Engine Architecture

`packages/lyrics-engine/` and `backend/app/modules/lyrics/` provide a unified, offline-capable lyrics system integrated with `PlaybackController` and `AudioEngineService`.

## Resolution Priority
1. User-selected / custom saved lyrics (`localStorage` per track).
2. Embedded local track lyrics (`LocalTrackRecord.metadata.lyrics`).
3. Authorized online provider (`LRCLIB` via `/api/v1/lyrics/resolve`) gated by `LyricsMatcher` confidence (`>= 0.55`) and instrumental track detection.

Outdated retrieval requests are cancelled via monotonic request sequencing (`requestSeq`) so lyrics from a previous song never appear on the current track.
