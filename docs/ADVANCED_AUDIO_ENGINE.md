# RELAX — Advanced Audio Engine Architecture

Phase 11 extends the Phase 04 `AudioEngineService` and `Html5AudioAdapter` inside `packages/audio-engine/` without creating a second audio engine.

## Core Modules
- `DspPipeline` (`packages/audio-engine/src/dsp/DspPipeline.ts`): Web Audio API signal processing graph.
- `EqualizerPresets` (`packages/audio-engine/src/dsp/EqualizerPresets.ts`): 20 built-in presets + JSON import/export validation.
- `NormalizationEngine` (`packages/audio-engine/src/dsp/NormalizationEngine.ts`): LUFS & ReplayGain gain calculation with peak protection.
- `CrossfadeManager` (`packages/audio-engine/src/dsp/CrossfadeManager.ts`): Equal-power transition curves and source eligibility checks.
- `AudioCapabilityManager` (`packages/audio-engine/src/dsp/AudioCapabilityManager.ts`): Runtime/source capability detection.
- `AudioOutputManager` (`packages/audio-engine/src/dsp/AudioOutputManager.ts`): Output device enumeration & `setSinkId()` routing.
- `AudioVisualizerEngine` (`packages/audio-engine/src/dsp/AudioVisualizerEngine.ts`): FFT spectrum, waveform, and peak extraction.
- `AudioProfileManager` (`packages/audio-engine/src/dsp/AudioProfileManager.ts`): Built-in & custom audio effect profiles.
