# Offline Sync Queue

`OfflineOutboxManager` (`packages/sync-core/src/OfflineOutboxManager.ts`) queues mutations locally when offline or before sync runs.

## Guarantees
- Persists pending operations to `localStorage` (with an in-memory fallback for non-browser tests).
- Deduplicates pending operations targeting the same `(entityType, entityId, action)`.
- Tracks `pending`, `in_flight`, `applied`, and `failed` states with retry counts.
- Preserves Guest Mode: local playback and outbox queuing work without an account.
