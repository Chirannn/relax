# RELAX — Real-Time Audio Visualizer

`AudioVisualizerEngine` extracts real FFT frequency bins (`getByteFrequencyData`), time-domain waveform (`getByteTimeDomainData`), and peak levels from `DspPipeline`'s `AnalyserNode`.

- **Monochrome Only**: Uses `#FFFFFF` bars on `#000000` background via `@relax/ui` `AudioVisualizer`.
- **Supported Modes**: `spectrum`, `waveform`, `circular`, `oscilloscope`, `minimal_bars`, `channel_meters`, `peak_meters`.
- **Resource & Accessibility Controls**: Respects `prefers-reduced-motion: reduce`, suspends when `document.hidden` or paused, caps frame rate by `performanceMode`, and disables itself when protected streams do not expose audio samples.
