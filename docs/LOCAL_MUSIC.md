# RELAX — Local Music Architecture (`@relax/local-music`)

- **Offline-First:** Local music operates without internet, backend, PostgreSQL, or Redis.
- **Zero File Mutation:** Original audio files are never modified, relocated, or deleted. Metadata edits are stored as non-destructive overrides.
- **Playback Integration:** `LocalPlaybackAdapter` registers with `@relax/player-core`'s `CompositeTrackResolver`, resolving `File` handles to `blob:` URLs on demand for `@relax/audio-engine`.
