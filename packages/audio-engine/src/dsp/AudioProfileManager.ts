import type { AudioEffectProfile, AudioEnhancementSettings } from '@relax/shared-types';
import { createDefaultAudioEnhancementSettings } from './EqualizerPresets';

export const BUILTIN_AUDIO_PROFILES: readonly AudioEffectProfile[] = [
  {
    id: 'default',
    name: 'Default',
    isBuiltin: true,
    settings: createDefaultAudioEnhancementSettings(),
  },
  {
    id: 'pure_audio',
    name: 'Pure Audio (Bypass)',
    isBuiltin: true,
    settings: {
      dspBypass: true,
      equalizerEnabled: false,
      normalizationMode: 'off',
      tone: { bassDb: 0, trebleDb: 0 },
      stereoBalance: 0,
      monoAudio: false,
    },
  },
  {
    id: 'headphones',
    name: 'Headphones',
    isBuiltin: true,
    settings: {
      dspBypass: false,
      equalizerEnabled: true,
      presetId: 'acoustic',
      normalizationMode: 'normal',
      crossfadeSeconds: 2,
    },
  },
  {
    id: 'speakers',
    name: 'Speakers',
    isBuiltin: true,
    settings: {
      dspBypass: false,
      equalizerEnabled: true,
      presetId: 'flat',
      normalizationMode: 'normal',
    },
  },
  {
    id: 'night_listening',
    name: 'Night Listening',
    isBuiltin: true,
    settings: {
      dspBypass: false,
      normalizationMode: 'quiet',
      dynamics: {
        enabled: true,
        preset: 'night',
        thresholdDb: -24,
        ratio: 4,
        attackSec: 0.005,
        releaseSec: 0.2,
        makeupGainDb: 2,
      },
    },
  },
  {
    id: 'study',
    name: 'Study / Focus',
    isBuiltin: true,
    settings: {
      dspBypass: false,
      equalizerEnabled: true,
      presetId: 'relax',
      normalizationMode: 'quiet',
      crossfadeSeconds: 4,
    },
  },
];

export class AudioProfileManager {
  validateProfileName(name: string): string {
    const clean = name.trim().slice(0, 64);
    if (!clean) throw new Error('Profile name cannot be empty.');
    return clean;
  }

  createCustomProfile(name: string, settings: AudioEnhancementSettings): AudioEffectProfile {
    return {
      id: `profile-${Date.now()}`,
      name: this.validateProfileName(name),
      isBuiltin: false,
      settings: structuredClone(settings),
    };
  }
}
