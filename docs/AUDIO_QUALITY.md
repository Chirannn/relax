# RELAX — Audio Quality & Diagnostics

`AudioSettingsSection` and `FullPlayerModal` display verified source metadata (`trackFormat`, `audioCodec`), configured settings (`playbackSpeed`, `equalizerActive`, `normalizationMode`), and live Web Audio measurements (`processingSampleRateHz`, `peakLevelDb`, `headroomReductionDb`, `processingLatencyMs`). Unknown values are explicitly shown as `Unavailable` or `Idle` rather than fabricated.

Lossless formats (`FLAC`, `WAV`, `ALAC`, `AIFF`) depend on browser/OS codec support. Browser `AudioContext` resamples to the OS mixer sample rate; bit-perfect Hi-Res direct output requires Phase 18 native audio drivers.
