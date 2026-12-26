# RELAX — Spoken Audio Playback, Progress, Bookmarks & Sleep Timer

- **Controls**: `FullPlayerModal.tsx` switches contextually to display `-15s` rewind, `+30s` forward, `Bookmark` capture, playback speed, and `Sleep Timer` (`15m` / end-of-track via `SleepTimerManager`).
- **Progress & Resume**: `ProgressAndBookmarkManager` computes `5s` resume rewind (`computeResumePositionMs`) and `>= 92%` completion (`isCompletedByListening`).
- **Offline**: Local audiobooks, bookmarks, and sleep timer operate offline in Guest Mode.
