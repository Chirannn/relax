# Device Capability Matrix

Each registered device declares `DeviceCapabilitySet`:

| Capability | Web | Windows / macOS / Linux | Android / iOS |
|---|---|---|---|
| `canPlayAudio` | Yes | Yes (Phase 18 native) | Yes (Phase 19 native) |
| `canReceiveRemoteCommands` | Yes (when authorized) | Yes | Yes |
| `canTransferPlayback` | Yes | Yes | Yes |
| `canSyncLibrary` | Yes | Yes | Yes |
| `canPlayLocalFiles` | Yes (IndexedDB/File API) | Yes | Yes |
