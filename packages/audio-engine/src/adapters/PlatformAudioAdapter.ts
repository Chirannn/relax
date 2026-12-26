import type { AudioEnhancementSettings, PlaybackError } from '@relax/shared-types';
import type { DspRuntimeMetrics } from '../dsp/DspPipeline';

export type AudioPlatform = 'web' | 'windows' | 'linux' | 'macos' | 'android' | 'ios';

export interface AdapterCallbacks {
  onReady?: (durationMs: number) => void;
  onPlay?: () => void;
  onPause?: () => void;
  onEnded?: () => void;
  onTimeUpdate?: (positionMs: number, durationMs: number, bufferedMs: number) => void;
  onBufferingChange?: (isBuffering: boolean) => void;
  onError?: (error: PlaybackError) => void;
}

export interface PlatformAudioAdapter {
  readonly platform: AudioPlatform;
  setCallbacks(callbacks: AdapterCallbacks): void;
  load(sourceUri: string, trackId?: string): Promise<void>;
  preload?(sourceUri: string): void;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(positionMs: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  getPositionMs(): number;
  getDurationMs(): number;
  setPlaybackSpeed?(speed: number, preservesPitch: boolean): void;
  setOutputDevice?(deviceId: string): Promise<boolean>;
  applyEnhancements?(settings: AudioEnhancementSettings): void;
  setNormalizationGainDb?(gainDb: number): void;
  getAnalyserNode?(): AnalyserNode | null;
  getDspMetrics?(): DspRuntimeMetrics | null;
  computeFrequencyResponse?(frequencies: readonly number[]): number[];
  dispose(): void;
}
