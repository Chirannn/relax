import type { PlaybackError, PlaybackStatus, QueueEntry, RepeatMode, Track } from '@relax/shared-types';

export interface AudioEventMap {
  TRACK_SELECTED: { track: Track };
  TRACK_LOADING: { track: Track };
  TRACK_READY: { track: Track; durationMs: number };
  PLAYBACK_STARTED: { track: Track };
  PLAYBACK_PAUSED: { track: Track | null; positionMs: number };
  PLAYBACK_RESUMED: { track: Track };
  PLAYBACK_STOPPED: { positionMs: number };
  PLAYBACK_ENDED: { track: Track };
  TRACK_CHANGED: { previousTrack: Track | null; currentTrack: Track | null };
  POSITION_CHANGED: { positionMs: number; durationMs: number; bufferedMs: number };
  VOLUME_CHANGED: { volume: number; isMuted: boolean };
  BUFFERING_STARTED: { track: Track | null };
  BUFFERING_ENDED: { track: Track | null };
  QUEUE_UPDATED: { queue: QueueEntry[] };
  SHUFFLE_CHANGED: { shuffle: boolean };
  REPEAT_CHANGED: { repeatMode: RepeatMode };
  PLAYBACK_ERROR: { error: PlaybackError };
  STATUS_CHANGED: { status: PlaybackStatus };
  AUDIO_EFFECT_ENABLED: { effect: string };
  AUDIO_EFFECT_DISABLED: { effect: string };
  EQUALIZER_UPDATED: { enabled: boolean; presetId: string; bands: number[]; preampDb: number };
  AUDIO_PRESET_CHANGED: { presetId: string };
  NORMALIZATION_UPDATED: { mode: string; gainDb: number };
  CROSSFADE_STARTED: { durationSec: number; fromTrackId?: string; toTrackId?: string };
  CROSSFADE_COMPLETED: { toTrackId?: string };
  GAPLESS_TRANSITION_COMPLETED: { trackId: string; mode: 'sample_accurate' | 'reduced_gap' };
  PLAYBACK_SPEED_CHANGED: { speed: number; preservesPitch: boolean };
  AUDIO_QUALITY_CHANGED: { quality: string };
  OUTPUT_DEVICE_CHANGED: { deviceId: string; label: string };
  OUTPUT_DEVICE_DISCONNECTED: { deviceId: string };
  AUDIO_CLIPPING_DETECTED: { peakDb: number; headroomReductionDb: number };
  AUDIO_CAPABILITIES_CHANGED: { sourceType: string };
  AUDIO_PROCESSING_ERROR: { component: string; message: string };
}

export type AudioEventType = keyof AudioEventMap;
export type AudioEventListener<K extends AudioEventType> = (payload: AudioEventMap[K]) => void;

export class AudioEventEmitter {
  private listeners = new Map<AudioEventType, Set<AudioEventListener<never>>>();

  on<K extends AudioEventType>(event: K, listener: AudioEventListener<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as AudioEventListener<never>);
    return () => this.off(event, listener);
  }

  off<K extends AudioEventType>(event: K, listener: AudioEventListener<K>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(listener as AudioEventListener<never>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends AudioEventType>(event: K, payload: AudioEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of [...set]) {
      (listener as AudioEventListener<K>)(payload);
    }
  }

  listenerCount(event?: AudioEventType): number {
    if (event) return this.listeners.get(event)?.size ?? 0;
    let total = 0;
    for (const set of this.listeners.values()) {
      total += set.size;
    }
    return total;
  }

  dispose(): void {
    this.listeners.clear();
  }
}
