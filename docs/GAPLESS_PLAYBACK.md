# RELAX — Gapless Playback

`PlaybackController` preloads the next queue track via `AudioEngineService.preloadNext()` using a dedicated `<audio preload="auto">` element in `Html5AudioAdapter`.

## Honest Classification
- **Web Runtime**: **Reduced-Gap** playback. Browser `HTMLAudioElement` transitions cannot guarantee sample-accurate 0-sample gapless decoding across arbitrary codecs.
- **Native Desktop/Mobile (Phase 18)**: Required for sample-accurate encoder-delay/padding stripping and continuous ring-buffer gapless output.
