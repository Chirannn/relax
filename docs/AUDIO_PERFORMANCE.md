# RELAX — Audio Performance & Optimization

`AudioPerformanceMode` adjusts DSP and visualizer resource consumption:
- **Battery Saver**: `256`-point FFT, `~20 fps` visualizer cap.
- **Balanced**: `1024`-point FFT, `~30 fps` visualizer cap.
- **High Quality**: `2048`-point FFT, `~60 fps` visualizer cap.

Visualizers automatically suspend when playback is paused, when `document.hidden` is true, or when `prefers-reduced-motion: reduce` is enabled. `DspPipeline` reuses a single `AudioContext` and single `MediaElementAudioSourceNode` graph without reallocating nodes on preset or band changes.
