import { describe, expect, it, vi } from 'vitest';
import type { AdapterCallbacks, PlatformAudioAdapter } from '@relax/audio-engine';
import type { Track } from '@relax/shared-types';
import {
  PlaybackController,
  PlaybackHistoryManager,
  PlaybackPersistence,
  QueueManager,
  type StorageLike,
} from '../index';

const makeTrack = (id: string, overrides?: Partial<Track>): Track => ({
  id,
  title: `Track ${id}`,
  artists: [{ id: 'art-1', name: 'RELAX Artist' }],
  durationMs: 120000,
  sourceType: 'local',
  providerId: 'local',
  sourceUri: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
  isPlayable: true,
  ...overrides,
});

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
}

function createFakeAdapter(): { adapter: PlatformAudioAdapter; emitEnded: () => void } {
  let cb: AdapterCallbacks = {};
  const adapter: PlatformAudioAdapter = {
    platform: 'web',
    setCallbacks: (callbacks) => {
      cb = callbacks;
    },
    load: vi.fn(async () => {
      cb.onReady?.(120000);
    }),
    play: vi.fn(async () => {
      cb.onPlay?.();
    }),
    pause: vi.fn(() => {
      cb.onPause?.();
    }),
    stop: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    getPositionMs: () => 0,
    getDurationMs: () => 120000,
    dispose: vi.fn(),
  };
  return {
    adapter,
    emitEnded: () => cb.onEnded?.(),
  };
}

describe('QueueManager', () => {
  it('assigns unique queueEntryId for duplicate tracks and supports reorder/remove', () => {
    const q = new QueueManager();
    const t1 = makeTrack('1');
    const e1 = q.enqueue(t1);
    const e2 = q.enqueue(t1);
    expect(e1.queueEntryId).not.toBe(e2.queueEntryId);

    expect(q.reorder(0, 1)).toBe(true);
    expect(q.getUpcoming()[0].queueEntryId).toBe(e2.queueEntryId);

    expect(q.removeByEntryId(e1.queueEntryId)).toBe(true);
    expect(q.getUpcoming()).toHaveLength(1);
  });

  it('supports Repeat One, Repeat All, and Shuffle restoration', () => {
    const q = new QueueManager();
    const tracks = [makeTrack('a'), makeTrack('b'), makeTrack('c')];
    q.playCollection(tracks, 0);

    q.setRepeatMode('one');
    expect(q.advance(false)?.track.id).toBe('a');

    q.setRepeatMode('all');
    expect(q.advance(true)?.track.id).toBe('b');
    expect(q.advance(true)?.track.id).toBe('c');
    expect(q.advance(true)?.track.id).toBe('a');

    q.setShuffle(true);
    expect(q.getUpcoming()).toHaveLength(2);
    q.setShuffle(false);
    expect(q.getUpcoming().map((e) => e.track.id)).toEqual(['b', 'c']);
  });
});

describe('PlaybackHistoryManager', () => {
  it('deduplicates active track starts and records completion', () => {
    const history = new PlaybackHistoryManager();
    const t1 = makeTrack('h1');
    const first = history.startTrack(t1);
    const duplicate = history.startTrack(t1);
    expect(first.historyId).toBe(duplicate.historyId);

    history.updateProgress(45000);
    const finished = history.finishActive(true, false);
    expect(finished?.completed).toBe(true);
    expect(finished?.listenedMs).toBe(45000);
  });
});

describe('PlaybackPersistence', () => {
  it('persists snapshot and sanitizes temporary blob URLs on restore', () => {
    const persistence = new PlaybackPersistence(createMemoryStorage());
    const blobTrack = makeTrack('b1', { sourceUri: 'blob:http://localhost:5173/abc' });

    persistence.save({
      lastTrack: blobTrack,
      lastPositionMs: 12000,
      queue: [],
      volume: 0.6,
      isMuted: false,
      shuffle: true,
      repeatMode: 'all',
    });

    const loaded = persistence.load();
    expect(loaded?.volume).toBe(0.6);
    expect(loaded?.shuffle).toBe(true);
    expect(loaded?.repeatMode).toBe('all');
    expect(loaded?.lastTrack?.isPlayable).toBe(false);
    expect(loaded?.lastTrack?.sourceUri).toBe('');
  });
});

describe('PlaybackController', () => {
  it('plays collections, advances automatically on track end, and handles unavailable tracks', async () => {
    const { adapter, emitEnded } = createFakeAdapter();
    const controller = new PlaybackController(adapter, {
      persistence: new PlaybackPersistence(createMemoryStorage()),
    });

    await controller.playCollection([makeTrack('1'), makeTrack('2')], 0);
    expect(controller.getState().currentTrack?.id).toBe('1');
    expect(controller.getState().isPlaying).toBe(true);

    emitEnded();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getState().currentTrack?.id).toBe('2');

    const unavailable = makeTrack('bad', { isPlayable: false, availabilityReason: 'File missing' });
    await controller.playTrack(unavailable);
    expect(controller.getState().status).toBe('unavailable');
    expect(controller.getState().error?.message).toBe('File missing');
  });
});
