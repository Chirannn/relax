# Synchronization Engine

Phase 17 introduces an offline-first incremental synchronization engine across `@relax/sync-core` and `backend/app/modules/sync/`.

## Architecture
- **Shared Core (`packages/sync-core`)**: `OfflineOutboxManager`, `ConflictResolver`, `HandoffStateMachine`, and `SyncDiagnostics`.
- **Backend (`backend/app/modules/sync/` & `backend/app/api/v1/sync.py`)**:
  - `SyncCursorModel` tracks monotonically increasing per-account revisions.
  - `SyncOperationModel` stores idempotent operation logs keyed by `operation_id`.
  - `DeletionTombstoneModel` prevents deleted items from reappearing during offline merges.
  - `SyncPreferenceModel` controls per-category sync toggles (`syncLibrary`, `syncPlaylists`, `syncListeningHistory`, `syncSpokenProgress`, `syncPreferences`, `wifiOnlySync`, `allowRemoteControl`, `localDiscoveryEnabled`).

## Device-Local Exclusions
Device-local filesystem paths, downloaded audio binaries, hardware volume, and audio output device selections are never uploaded or synchronized across devices.
