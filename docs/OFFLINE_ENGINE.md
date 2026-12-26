# RELAX — Offline Engine Architecture

`packages/offline-core/` and `apps/web/src/store/useOfflineStore.ts` provide centralized download scheduling, SHA-256 verification, IndexedDB blob storage (`relax-offline-media`), license validation, and an `OfflineContentResolver` adapter registered on the shared `PlaybackController`.
