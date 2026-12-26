# Conflict Resolution

`ConflictResolver` (`packages/sync-core/src/ConflictResolver.ts`) provides deterministic conflict resolution per entity type:
- **Spoken Progress (`podcast_progress`, `audiobook_progress`)**: `max_progress` — preserves completion status and furthest playback position.
- **Playlists (`playlist`, `playlist_entry`)**: `union_merge` — merges entries while respecting `DeletionTombstone` records.
- **Tombstone Enforcement**: `isDeletedByTombstone` ensures deleted entries are not resurrected by stale offline clients.
