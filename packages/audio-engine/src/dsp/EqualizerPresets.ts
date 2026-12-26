import type { AudioEnhancementSettings, EqualizerPreset } from '@relax/shared-types';

export const BUILTIN_EQ_PRESETS: readonly EqualizerPreset[] = [
  { id: 'flat', name: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preampDb: 0, isBuiltin: true },
  { id: 'acoustic', name: 'Acoustic', bands: [3, 2.5, 1.5, 1, 1.5, 1.5, 2, 2.5, 2.5, 1.5], preampDb: -1.5, isBuiltin: true },
  { id: 'bass_boost', name: 'Bass Boost', bands: [6, 5, 4, 2.5, 1, 0, 0, 0, 0, 0], preampDb: -3, isBuiltin: true },
  { id: 'bass_reducer', name: 'Bass Reducer', bands: [-6, -5, -4, -2.5, -1, 0, 0, 0, 0, 0], preampDb: 0, isBuiltin: true },
  { id: 'classical', name: 'Classical', bands: [3, 2.5, 1.5, 0, -1, -1, 0, 1.5, 2.5, 3], preampDb: -1.5, isBuiltin: true },
  { id: 'dance', name: 'Dance', bands: [4.5, 5.5, 3.5, 0, 1.5, 2.5, 3, 2.5, 2, 1], preampDb: -3, isBuiltin: true },
  { id: 'deep_bass', name: 'Deep Bass', bands: [8, 6.5, 4.5, 2, 0, -1, -1, 0, 0, 0], preampDb: -4, isBuiltin: true },
  { id: 'electronic', name: 'Electronic', bands: [4.5, 4, 1.5, 0, -1.5, 1.5, 1, 2, 3.5, 4], preampDb: -2.5, isBuiltin: true },
  { id: 'hip_hop', name: 'Hip-Hop', bands: [5.5, 4.5, 2, 1.5, -1, -0.5, 1, 1.5, 2.5, 3], preampDb: -3, isBuiltin: true },
  { id: 'jazz', name: 'Jazz', bands: [2.5, 2, 1, 1.5, -1.5, -1.5, 0, 1.5, 2.5, 2.5], preampDb: -1.5, isBuiltin: true },
  { id: 'lofi', name: 'Lo-fi', bands: [2.5, 3, 2, 1, 0, -1, -2.5, -4, -5, -6], preampDb: -1.5, isBuiltin: true },
  { id: 'pop', name: 'Pop', bands: [-1.5, -1, 0.5, 2, 3.5, 3.5, 2, 0.5, -0.5, -1], preampDb: -2, isBuiltin: true },
  { id: 'rock', name: 'Rock', bands: [4, 3, 1.5, -0.5, -1.5, 0, 2, 3.5, 4, 3.5], preampDb: -2, isBuiltin: true },
  { id: 'metal', name: 'Metal', bands: [4.5, 3.5, 1, -2, -3, 0, 2.5, 4, 4.5, 3.5], preampDb: -2.5, isBuiltin: true },
  { id: 'vocal_boost', name: 'Vocal Boost', bands: [-3, -2, -1, 1, 3.5, 4.5, 3.5, 2, 0, -1], preampDb: -2, isBuiltin: true },
  { id: 'treble_boost', name: 'Treble Boost', bands: [0, 0, 0, 0, 0, 1, 2.5, 4, 5, 6], preampDb: -3, isBuiltin: true },
  { id: 'treble_reducer', name: 'Treble Reducer', bands: [0, 0, 0, 0, 0, -1, -2.5, -4, -5, -6], preampDb: 0, isBuiltin: true },
  { id: 'podcast', name: 'Podcast', bands: [-4, -3, -1, 1.5, 3, 3.5, 3, 1.5, -1, -2], preampDb: -1.5, isBuiltin: true },
  { id: 'relax', name: 'Relax', bands: [2, 1.5, 1, 0, -0.5, -0.5, 0.5, 1, 1.5, 1], preampDb: -1, isBuiltin: true },
  { id: 'custom', name: 'Custom', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], preampDb: 0, isBuiltin: true },
];

export function clampGainDb(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(12, Math.max(-12, Math.round(value * 10) / 10));
}

export function normalizePresetBands(bands: readonly number[]): number[] {
  const result = new Array<number>(10).fill(0);
  for (let i = 0; i < 10; i++) {
    result[i] = clampGainDb(bands[i] ?? 0);
  }
  return result;
}

export function validateImportedPreset(raw: unknown): EqualizerPreset {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid preset JSON payload.');
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 64) : 'Imported Preset';
  const id =
    typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{2,64}$/.test(obj.id)
      ? obj.id
      : `custom-${Date.now()}`;
  if (!Array.isArray(obj.bands) || obj.bands.length !== 10) {
    throw new Error('Preset must define exactly 10 frequency bands.');
  }
  const bands = obj.bands.map((v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      throw new Error('All equalizer band gains must be finite numbers.');
    }
    return clampGainDb(v);
  });
  const preampDb = typeof obj.preampDb === 'number' ? clampGainDb(obj.preampDb) : 0;
  return { id, name, bands, preampDb, isBuiltin: false };
}

export function createDefaultAudioEnhancementSettings(): AudioEnhancementSettings {
  return {
    dspBypass: false,
    equalizerEnabled: false,
    presetId: 'flat',
    bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preampDb: 0,
    autoHeadroom: true,
    tone: { bassDb: 0, trebleDb: 0 },
    stereoBalance: 0,
    monoAudio: false,
    normalizationMode: 'off',
    dynamics: {
      enabled: false,
      preset: 'off',
      thresholdDb: -18,
      ratio: 2.5,
      attackSec: 0.01,
      releaseSec: 0.25,
      makeupGainDb: 0,
    },
    crossfadeSeconds: 0,
    gaplessEnabled: true,
    playbackSpeed: 1.0,
    preservesPitch: true,
    visualizerEnabled: true,
    visualizerMode: 'spectrum',
    performanceMode: 'balanced',
    preferredOutputDeviceId: 'default',
    activeProfileId: 'default',
  };
}
