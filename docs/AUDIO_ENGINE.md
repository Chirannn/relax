# RELAX — Audio Engine (`@relax/audio-engine`)

## Overview
`@relax/audio-engine` provides the single authoritative playback engine shared across all RELAX views.

## Components
- **`AudioEngineService`:** Coordinates the active `PlatformAudioAdapter`, volume clamping (`0..1`), mute/unmute restoration, bounded retry recovery, and gapless next-track preloading.
- **`Html5AudioAdapter`:** Web `PlatformAudioAdapter` backed by a single `HTMLAudioElement` (plus secondary preload element), throttled `timeupdate` (~200ms), `blob:` URL revocation, and buffering/error classification.
- **`PlaybackRecoveryManager`:** Classifies errors (`NETWORK`, `DECODE`, `UNSUPPORTED_FORMAT`, `AUTOPLAY_BLOCKED`, etc.) and enforces bounded retries (max 2 for transient network errors; 0 for permanent failures).
- **`AudioEventEmitter`:** Typed pub/sub event bus with clean unsubscribe and `dispose()`.

## Platform Compatibility
- **Web:** Implemented via `Html5AudioAdapter`, keyboard shortcuts, and `navigator.mediaSession`.
- **Desktop (Windows, Linux, macOS) & Mobile (Android, iOS):** `PlatformAudioAdapter` interface is defined; native platform adapters are scheduled for Phase 18.
