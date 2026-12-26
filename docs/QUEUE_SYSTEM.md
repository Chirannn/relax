# RELAX — Queue System (`QueueManager`)

- **Unique Entries:** Every queued track receives a unique `queueEntryId`, allowing duplicate tracks to be reordered or removed independently.
- **Operations:** `playSelected`, `playCollection`, `enqueue`, `playNext`, `insertAt`, `removeByEntryId`, `reorder`, `replaceQueue`, `clear`.
- **Shuffle:** Fisher-Yates shuffle on upcoming entries while preserving `currentEntry` and `originalUpcoming` order for clean restoration when shuffle is disabled.
- **Repeat Modes:**
  - `off`: Advances through `upcoming` and stops when empty.
  - `all`: Restarts the full cycle after the final track.
  - `one`: Replays `currentEntry` on automatic track completion while still allowing manual `next`/`previous`.
