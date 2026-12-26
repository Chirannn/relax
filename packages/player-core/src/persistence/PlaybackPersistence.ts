import type { RepeatMode, Track } from '@relax/shared-types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PersistedPlaybackSnapshot {
  lastTrack: Track | null;
  lastPositionMs: number;
  queue: Track[];
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
}

const STORAGE_KEY = 'relax.playback.v1';

function sanitizeTrack(track: Track | null): Track | null {
  if (!track || !track.id || !track.title) return null;
  // Never persist temporary signed/blob URLs as permanent playable URIs without re-resolution
  if (track.sourceUri.startsWith('blob:')) {
    return {
      ...track,
      sourceUri: '',
      isPlayable: false,
      availabilityReason: 'Local file session expired. Please re-select the local file.',
    };
  }
  return track;
}

export class PlaybackPersistence {
  constructor(
    private readonly storage: StorageLike | null = typeof window !== 'undefined' ? window.localStorage : null
  ) {}

  save(snapshot: PersistedPlaybackSnapshot): void {
    if (!this.storage) return;
    try {
      const sanitized: PersistedPlaybackSnapshot = {
        ...snapshot,
        lastTrack: sanitizeTrack(snapshot.lastTrack),
        queue: snapshot.queue.map((t) => sanitizeTrack(t)).filter((t): t is Track => t !== null),
      };
      this.storage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Ignore storage quota or private browsing errors.
    }
  }

  load(): PersistedPlaybackSnapshot | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PersistedPlaybackSnapshot>;
      return {
        lastTrack: sanitizeTrack(parsed.lastTrack ?? null),
        lastPositionMs: typeof parsed.lastPositionMs === 'number' ? Math.max(0, parsed.lastPositionMs) : 0,
        queue: Array.isArray(parsed.queue) ? parsed.queue : [],
        volume: typeof parsed.volume === 'number' ? Math.min(Math.max(parsed.volume, 0), 1) : 0.85,
        isMuted: Boolean(parsed.isMuted),
        shuffle: Boolean(parsed.shuffle),
        repeatMode:
          parsed.repeatMode === 'one' || parsed.repeatMode === 'all' ? parsed.repeatMode : 'off',
      };
    } catch {
      return null;
    }
  }

  clear(): void {
    this.storage?.removeItem(STORAGE_KEY);
  }
}
