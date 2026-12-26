# RELAX — Music Radio Engine

- **Seeds:** `trending`, `genre`, `mood`, `language`, `local`.
- **Playback:** Generates a bounded queue and dispatches it to `playbackController.playCollection(...)`, sharing `QueueManager` and `Html5AudioAdapter` with all other playback modes.
- **Offline Local Radio:** `useDiscoveryStore.startRadio('local', ...)` generates shuffled local-only radio queues without backend or internet connectivity.
