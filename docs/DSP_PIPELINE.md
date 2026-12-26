# RELAX — Digital Signal Processing (DSP) Pipeline

## Processing Graph
`MediaElementAudioSourceNode` → `Input Gain (Preamp + Auto Headroom)` → `Normalization Gain` → `10× Peaking BiquadFilterNodes` → `Bass Low-Shelf (110 Hz)` → `Treble High-Shelf (6000 Hz)` → `StereoPannerNode (Balance / Mono)` → `DynamicsCompressorNode` → `Peak Limiter (-0.5 dBFS)` → `AnalyserNode (Non-destructive)` → `Master Gain` → `AudioDestinationNode`.

## Safety & Fallbacks
- **Direct DSP Bypass**: Sets all filter gains to `0 dB`, disables dynamics, resets panner, and preserves clean playback.
- **Auto Headroom**: Attenuates input gain proportionally when positive EQ/tone boosts are active.
- **Nyquist Guard**: Disables EQ bands at or above `0.45 * sampleRate`.
- **Graceful Fallback**: If Web Audio graph attachment fails (e.g. missing `AudioContext` or CORS restriction), `Html5AudioAdapter` falls back to native HTML5 Audio playback without interrupting playback.
