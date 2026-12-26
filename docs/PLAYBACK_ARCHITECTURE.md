# RELAX — Playback Architecture (`@relax/player-core`)

## Playback Flow
```text
User selects track
        ↓
PlaybackController (race-safe loadRequestId)
        ↓
CompositeTrackResolver (LocalSourceAdapter / StreamSourceAdapter)
        ↓
AudioEngineService -> PlatformAudioAdapter (Html5AudioAdapter)
        ↓
PlaybackState + QueueManager + PlaybackHistoryManager + PlaybackPersistence
        ↓
usePlayerShellStore -> PlayerBar / FullPlayerModal / QueueDrawer / MediaSession
```

## Persistence & History
- **`PlaybackPersistence`:** Persists `lastTrack`, `lastPositionMs`, `queue`, `volume`, `isMuted`, `shuffle`, and `repeatMode` to `localStorage`. Restores paused (never auto-plays loudly on launch) and sanitizes expired `blob:` URLs.
- **`PlaybackHistoryManager`:** Tracks `startedAt`, `endedAt`, `listenedMs`, `sourceType`, `skipped`, and `completed` with deduplication.
