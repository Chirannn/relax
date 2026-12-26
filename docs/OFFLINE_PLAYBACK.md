# RELAX — Offline Playback & Manual Offline Mode

`ManagedOfflineResolverAdapter` is registered on `playbackController.resolver` and resolves completed, license-valid offline blobs through the shared `AudioEngineService`. Manual Offline Mode pauses background downloads and preserves local + downloaded playback.
