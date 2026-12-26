# RELAX — Lyrics Synchronization

`LyricsSyncEngine` (`packages/lyrics-engine/src/LyricsSyncEngine.ts`) uses `O(log n)` binary search against `AudioEngineService`'s authoritative `positionMs` plus the user's persisted per-track `timingOffsetMs` (`[-10000, +10000]` ms).

- **Line-level sync**: Highlights active line, auto-scrolls smoothly (suspending on manual scroll), and supports click-to-seek.
- **Word-level sync**: Highlights individual words in Enhanced LRC (`<mm:ss.xx>`) via secondary binary search without fabricating word timestamps when only line sync exists.
