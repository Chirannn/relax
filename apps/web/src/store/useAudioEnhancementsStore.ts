import { create } from 'zustand';
import {
  AudioCapabilityManager,
  AudioOutputManager,
  AudioProfileManager,
  BUILTIN_AUDIO_PROFILES,
  BUILTIN_EQ_PRESETS,
  NormalizationEngine,
  clampGainDb,
  createDefaultAudioEnhancementSettings,
  validateImportedPreset,
} from '@relax/audio-engine';
import type {
  AudioCapabilities,
  AudioDiagnostics,
  AudioEffectProfile,
  AudioEnhancementSettings,
  AudioOutputDevice,
  AudioPerformanceMode,
  CompressionPreset,
  EqualizerPreset,
  NormalizationMode,
  Track,
  VisualizerMode,
} from '@relax/shared-types';
import { playbackController } from './usePlayerShellStore';

const STORAGE_KEY = 'relax.audio.enhancements.v1';
const CUSTOM_PRESETS_KEY = 'relax.audio.custom_presets.v1';
const CUSTOM_PROFILES_KEY = 'relax.audio.custom_profiles.v1';

const capabilityManager = new AudioCapabilityManager();
const outputManager = new AudioOutputManager();
const normalizationEngine = new NormalizationEngine();
const profileManager = new AudioProfileManager();

function loadStoredSettings(): AudioEnhancementSettings {
  const defaults = createDefaultAudioEnhancementSettings();
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioEnhancementSettings>;
    return {
      ...defaults,
      ...parsed,
      bands: Array.isArray(parsed.bands) && parsed.bands.length === 10
        ? parsed.bands.map(clampGainDb)
        : defaults.bands,
      tone: {
        bassDb: clampGainDb(parsed.tone?.bassDb ?? 0),
        trebleDb: clampGainDb(parsed.tone?.trebleDb ?? 0),
      },
      dynamics: { ...defaults.dynamics, ...(parsed.dynamics ?? {}) },
      playbackSpeed: Math.max(0.5, Math.min(2.0, parsed.playbackSpeed ?? 1.0)),
      crossfadeSeconds: Math.max(0, Math.min(12, parsed.crossfadeSeconds ?? 0)),
    };
  } catch {
    return defaults;
  }
}

function loadStoredJson<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

interface AudioEnhancementsState {
  settings: AudioEnhancementSettings;
  customPresets: EqualizerPreset[];
  customProfiles: AudioEffectProfile[];
  outputDevices: AudioOutputDevice[];
  capabilities: AudioCapabilities;
  diagnostics: AudioDiagnostics;

  applyAndPersist: (patch: Partial<AudioEnhancementSettings>) => void;
  setEqualizerBand: (index: number, gainDb: number) => void;
  selectPreset: (presetId: string) => void;
  saveCustomPreset: (name: string) => EqualizerPreset;
  deleteCustomPreset: (presetId: string) => void;
  importPresetJson: (jsonText: string) => EqualizerPreset;
  setTone: (bassDb: number, trebleDb: number) => void;
  setCompressionPreset: (preset: CompressionPreset) => void;
  setNormalizationMode: (mode: NormalizationMode) => void;
  setPlaybackSpeed: (speed: number, preservesPitch?: boolean) => void;
  setPerformanceMode: (mode: AudioPerformanceMode) => void;
  setVisualizerMode: (mode: VisualizerMode) => void;
  applyProfile: (profileId: string) => void;
  saveCustomProfile: (name: string) => AudioEffectProfile;
  deleteCustomProfile: (profileId: string) => void;
  refreshOutputDevices: () => Promise<void>;
  selectOutputDevice: (deviceId: string) => Promise<void>;
  updateCapabilitiesForTrack: (track: Track | null) => void;
  refreshDiagnostics: (track: Track | null) => void;
  resetAll: () => void;
}

const initialSettings = loadStoredSettings();
playbackController.engine.applyEnhancements(initialSettings);

export const useAudioEnhancementsStore = create<AudioEnhancementsState>((set, get) => ({
  settings: initialSettings,
  customPresets: loadStoredJson<EqualizerPreset[]>(CUSTOM_PRESETS_KEY, []),
  customProfiles: loadStoredJson<AudioEffectProfile[]>(CUSTOM_PROFILES_KEY, []),
  outputDevices: [{ deviceId: 'default', label: 'System Default Audio Output', isDefault: true }],
  capabilities: capabilityManager.detect(),
  diagnostics: {
    trackFormat: null,
    audioCodec: null,
    bitrateKbps: null,
    sampleRateHz: null,
    bitDepth: null,
    channelCount: null,
    processingSampleRateHz: null,
    playbackSpeed: initialSettings.playbackSpeed,
    outputDeviceLabel: 'System Default Audio Output',
    equalizerActive: initialSettings.equalizerEnabled && !initialSettings.dspBypass,
    normalizationActive: initialSettings.normalizationMode !== 'off' && !initialSettings.dspBypass,
    normalizationGainDb: 0,
    activeEffects: [],
    peakLevelDb: null,
    headroomReductionDb: 0,
    clippingDetected: false,
    processingLatencyMs: null,
    dspBypassed: initialSettings.dspBypass,
  },

  applyAndPersist: (patch) => {
    const next = { ...get().settings, ...patch };
    saveJson(STORAGE_KEY, next);
    playbackController.engine.applyEnhancements(next);
    set({ settings: next });
  },

  setEqualizerBand: (index, gainDb) => {
    const bands = [...get().settings.bands];
    bands[index] = clampGainDb(gainDb);
    get().applyAndPersist({ bands, presetId: 'custom', equalizerEnabled: true });
  },

  selectPreset: (presetId) => {
    const all = [...BUILTIN_EQ_PRESETS, ...get().customPresets];
    const found = all.find((p) => p.id === presetId);
    if (!found) return;
    get().applyAndPersist({
      presetId: found.id,
      bands: [...found.bands],
      preampDb: found.preampDb,
      equalizerEnabled: found.id !== 'flat' || get().settings.equalizerEnabled,
    });
  },

  saveCustomPreset: (name) => {
    const cleanName = name.trim().slice(0, 64) || 'Custom Preset';
    const preset: EqualizerPreset = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      bands: [...get().settings.bands],
      preampDb: get().settings.preampDb,
      isBuiltin: false,
    };
    const nextPresets = [...get().customPresets, preset];
    saveJson(CUSTOM_PRESETS_KEY, nextPresets);
    set({ customPresets: nextPresets });
    get().applyAndPersist({ presetId: preset.id });
    return preset;
  },

  deleteCustomPreset: (presetId) => {
    const nextPresets = get().customPresets.filter((p) => p.id !== presetId);
    saveJson(CUSTOM_PRESETS_KEY, nextPresets);
    set({ customPresets: nextPresets });
    if (get().settings.presetId === presetId) {
      get().selectPreset('flat');
    }
  },

  importPresetJson: (jsonText) => {
    const parsed = validateImportedPreset(JSON.parse(jsonText));
    const nextPresets = [...get().customPresets, parsed];
    saveJson(CUSTOM_PRESETS_KEY, nextPresets);
    set({ customPresets: nextPresets });
    get().applyAndPersist({
      presetId: parsed.id,
      bands: [...parsed.bands],
      preampDb: parsed.preampDb,
      equalizerEnabled: true,
    });
    return parsed;
  },

  setTone: (bassDb, trebleDb) => {
    get().applyAndPersist({
      tone: {
        bassDb: clampGainDb(bassDb),
        trebleDb: clampGainDb(trebleDb),
      },
    });
  },

  setCompressionPreset: (preset) => {
    const map: Record<CompressionPreset, AudioEnhancementSettings['dynamics']> = {
      off: { enabled: false, preset: 'off', thresholdDb: -18, ratio: 1, attackSec: 0.01, releaseSec: 0.25, makeupGainDb: 0 },
      light: { enabled: true, preset: 'light', thresholdDb: -18, ratio: 2, attackSec: 0.015, releaseSec: 0.25, makeupGainDb: 1 },
      night: { enabled: true, preset: 'night', thresholdDb: -26, ratio: 4, attackSec: 0.005, releaseSec: 0.2, makeupGainDb: 2.5 },
      speech: { enabled: true, preset: 'speech', thresholdDb: -22, ratio: 3, attackSec: 0.005, releaseSec: 0.15, makeupGainDb: 2 },
    };
    get().applyAndPersist({ dynamics: map[preset] });
  },

  setNormalizationMode: (mode) => {
    get().applyAndPersist({ normalizationMode: mode });
    const currentTrack = playbackController.getState().currentTrack;
    const norm = normalizationEngine.computeGain(mode, { track: currentTrack });
    playbackController.engine.setNormalizationGainDb(mode, norm.gainDb);
  },

  setPlaybackSpeed: (speed, preservesPitch) => {
    const clamped = Math.max(0.5, Math.min(2.0, speed));
    const keepPitch = preservesPitch ?? get().settings.preservesPitch;
    get().applyAndPersist({ playbackSpeed: clamped, preservesPitch: keepPitch });
    playbackController.engine.setPlaybackSpeed(clamped, keepPitch);
  },

  setPerformanceMode: (mode) => {
    get().applyAndPersist({ performanceMode: mode });
  },

  setVisualizerMode: (mode) => {
    get().applyAndPersist({ visualizerMode: mode });
  },

  applyProfile: (profileId) => {
    const all = [...BUILTIN_AUDIO_PROFILES, ...get().customProfiles];
    const found = all.find((p) => p.id === profileId);
    if (!found) return;
    get().applyAndPersist({ ...found.settings, activeProfileId: found.id });
  },

  saveCustomProfile: (name) => {
    const profile = profileManager.createCustomProfile(name, get().settings);
    const next = [...get().customProfiles, profile];
    saveJson(CUSTOM_PROFILES_KEY, next);
    set({ customProfiles: next });
    get().applyAndPersist({ activeProfileId: profile.id });
    return profile;
  },

  deleteCustomProfile: (profileId) => {
    const next = get().customProfiles.filter((p) => p.id !== profileId);
    saveJson(CUSTOM_PROFILES_KEY, next);
    set({ customProfiles: next });
  },

  refreshOutputDevices: async () => {
    const devices = await outputManager.listOutputDevices();
    set({ outputDevices: devices });
  },

  selectOutputDevice: async (deviceId) => {
    const device = get().outputDevices.find((d) => d.deviceId === deviceId);
    await playbackController.engine.setOutputDevice(deviceId, device?.label ?? 'System Default');
    get().applyAndPersist({ preferredOutputDeviceId: deviceId });
  },

  updateCapabilitiesForTrack: (track) => {
    const capabilities = capabilityManager.detect({ track });
    set({ capabilities });
  },

  refreshDiagnostics: (track) => {
    const s = get().settings;
    const metrics = playbackController.engine.getDspMetrics();
    const activeEffects: string[] = [];
    if (!s.dspBypass) {
      if (s.equalizerEnabled) activeEffects.push(`10-Band EQ (${s.presetId})`);
      if (s.tone.bassDb !== 0 || s.tone.trebleDb !== 0) activeEffects.push('Tone Controls');
      if (s.monoAudio) activeEffects.push('Mono');
      else if (s.stereoBalance !== 0) activeEffects.push('Stereo Balance');
      if (s.normalizationMode !== 'off') activeEffects.push(`Normalization (${s.normalizationMode})`);
      if (s.dynamics.enabled) activeEffects.push(`Dynamics (${s.dynamics.preset})`);
      if (s.crossfadeSeconds > 0) activeEffects.push(`Crossfade (${s.crossfadeSeconds}s)`);
    }
    const dev = get().outputDevices.find((d) => d.deviceId === s.preferredOutputDeviceId);

    set({
      diagnostics: {
        trackFormat: track?.audioFormat ?? null,
        audioCodec: track?.audioFormat ?? null,
        bitrateKbps: null,
        sampleRateHz: null,
        bitDepth: null,
        channelCount: s.monoAudio ? 1 : 2,
        processingSampleRateHz: metrics?.sampleRateHz ?? null,
        playbackSpeed: s.playbackSpeed,
        outputDeviceLabel: dev?.label ?? 'System Default Audio Output',
        equalizerActive: s.equalizerEnabled && !s.dspBypass,
        normalizationActive: s.normalizationMode !== 'off' && !s.dspBypass,
        normalizationGainDb: 0,
        activeEffects,
        peakLevelDb: metrics?.peakLevelDb ?? null,
        headroomReductionDb: metrics?.headroomReductionDb ?? 0,
        clippingDetected: metrics?.clippingDetected ?? false,
        processingLatencyMs: metrics?.processingLatencyMs ?? null,
        dspBypassed: s.dspBypass,
      },
    });
  },

  resetAll: () => {
    const defaults = createDefaultAudioEnhancementSettings();
    saveJson(STORAGE_KEY, defaults);
    playbackController.engine.applyEnhancements(defaults);
    set({ settings: defaults });
  },
}));
