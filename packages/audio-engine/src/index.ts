export { AudioEngineService } from './AudioEngineService';
export { Html5AudioAdapter } from './adapters/Html5AudioAdapter';
export type {
  AdapterCallbacks,
  AudioPlatform,
  PlatformAudioAdapter,
} from './adapters/PlatformAudioAdapter';
export {
  AudioEventEmitter,
  type AudioEventListener,
  type AudioEventMap,
  type AudioEventType,
} from './events/AudioEventEmitter';
export { PlaybackRecoveryManager } from './recovery/PlaybackRecoveryManager';
export {
  BUILTIN_EQ_PRESETS,
  clampGainDb,
  createDefaultAudioEnhancementSettings,
  normalizePresetBands,
  validateImportedPreset,
} from './dsp/EqualizerPresets';
export { DspPipeline, type DspRuntimeMetrics } from './dsp/DspPipeline';
export { NormalizationEngine, NORMALIZATION_TARGETS_LUFS, type NormalizationResult } from './dsp/NormalizationEngine';
export { CrossfadeManager, type CrossfadeCurvePoint } from './dsp/CrossfadeManager';
export { AudioCapabilityManager } from './dsp/AudioCapabilityManager';
export { AudioOutputManager } from './dsp/AudioOutputManager';
export { AudioVisualizerEngine, type VisualizerSampleFrame } from './dsp/AudioVisualizerEngine';
export { AudioProfileManager, BUILTIN_AUDIO_PROFILES } from './dsp/AudioProfileManager';
