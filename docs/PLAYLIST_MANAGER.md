# RELAX — Playlist Manager

- **Mixed-Source Entries:** Each `PlaylistEntry` has a unique `entryId` supporting intentional duplicate tracks and mixed `local` + `stream` sources.
- **Concurrency:** Backend endpoints enforce `expectedRevision` optimistic concurrency control (`409 Conflict` on stale revisions).
- **Operations:** Create, rename, edit description, duplicate, merge, clear, add/remove by `entryId`, reorder, search within playlist, and play/shuffle via `PlaybackController`.
