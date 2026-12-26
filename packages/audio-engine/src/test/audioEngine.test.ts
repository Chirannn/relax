import { describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import {
  AudioEngineService,
  AudioEventEmitter,
  PlaybackRecoveryManager,
  type AdapterCallbacks,
  type PlatformAudioAdapter,
} from '../index';

function createMockAdapter(): {
  adapter: PlatformAudioAdapter;
  trigger: AdapterCallbacks;
} {
  let callbacks: AdapterCallbacks = {};
  const adapter: PlatformAudioAdapter = {
    platform: 'web',
    setCallbacks: (cb) => {
      callbacks = cb;
    },
    load: vi.fn(async () => {
      callbacks.onReady?.(180000);
    }),
    play: vi.fn(async () => {
      callbacks.onPlay?.();
    }),
    pause: vi.fn(() => {
      callbacks.onPause?.();
    }),
    stop: vi.fn(),
    seek: vi.fn((pos) => {
      callbacks.onTimeUpdate?.(pos, 180000, pos);
    }),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    getPositionMs: () => 0,
    getDurationMs: () => 180000,
    dispose: vi.fn(),
  };

  return {
    adapter,
    trigger: {
      onReady: (d) => callbacks.onReady?.(d),
      onPlay: () => callbacks.onPlay?.(),
      onPause: () => callbacks.onPause?.(),
      onEnded: () => callbacks.onEnded?.(),
      onError: (e) => callbacks.onError?.(e),
    },
  };
}

const sampleTrack: Track = {
  id: 'trk-audio-1',
  title: 'Silent Sine 440Hz',
  artists: [{ id: 'art-1', name: 'Test Tone' }],
  durationMs: 180000,
  sourceType: 'local',
  providerId: 'local',
  sourceUri: 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=',
  isPlayable: true,
};

describe('AudioEventEmitter', () => {
  it('subscribes, emits, and cleans up listeners on dispose', () => {
    const emitter = new AudioEventEmitter();
    const handler = vi.fn();
    const unsub = emitter.on('VOLUME_CHANGED', handler);
    emitter.emit('VOLUME_CHANGED', { volume: 0.5, isMuted: false });
    expect(handler).toHaveBeenCalledWith({ volume: 0.5, isMuted: false });

    unsub();
    expect(emitter.listenerCount('VOLUME_CHANGED')).toBe(0);

    emitter.on('PLAYBACK_STARTED', vi.fn());
    emitter.dispose();
    expect(emitter.listenerCount()).toBe(0);
  });
});

describe('PlaybackRecoveryManager', () => {
  it('classifies media errors and enforces bounded retries', () => {
    const recovery = new PlaybackRecoveryManager(2);
    const networkErr = recovery.classifyError({ code: 2 }, 'trk-1');
    expect(networkErr.code).toBe('NETWORK');
    expect(networkErr.recoverable).toBe(true);
    expect(recovery.canRetry('trk-1', networkErr)).toBe(true);
    recovery.recordRetry('trk-1');
    recovery.recordRetry('trk-1');
    expect(recovery.canRetry('trk-1', networkErr)).toBe(false);

    const decodeErr = recovery.classifyError({ code: 3 }, 'trk-1');
    expect(decodeErr.code).toBe('DECODE');
    expect(recovery.canRetry('trk-1', decodeErr)).toBe(false);
  });
});

describe('AudioEngineService', () => {
  it('clamps volume and restores previous volume on unmute', () => {
    const { adapter } = createMockAdapter();
    const engine = new AudioEngineService(adapter);

    engine.setVolume(1.5);
    expect(engine.getVolume()).toEqual({ volume: 1, isMuted: false });

    engine.setVolume(0.42);
    engine.setMuted(true);
    expect(engine.getVolume()).toEqual({ volume: 0.42, isMuted: true });

    engine.setMuted(false);
    expect(engine.getVolume()).toEqual({ volume: 0.42, isMuted: false });
  });

  it('loads, plays, pauses, and handles bounded network error recovery', async () => {
    const { adapter, trigger } = createMockAdapter();
    const engine = new AudioEngineService(adapter);
    const onError = vi.fn();
    engine.events.on('PLAYBACK_ERROR', onError);

    await engine.load(sampleTrack, sampleTrack.sourceUri);
    expect(engine.getStatus()).toBe('ready');

    await engine.play();
    expect(engine.getStatus()).toBe('playing');

    // First 2 recoverable network errors trigger retry instead of failing immediately
    trigger.onError?.({ code: 'NETWORK', message: 'drop', recoverable: true, trackId: sampleTrack.id });
    trigger.onError?.({ code: 'NETWORK', message: 'drop', recoverable: true, trackId: sampleTrack.id });
    expect(onError).not.toHaveBeenCalled();

    // 3rd error exceeds maxRetries and emits PLAYBACK_ERROR
    trigger.onError?.({ code: 'NETWORK', message: 'drop', recoverable: true, trackId: sampleTrack.id });
    expect(onError).toHaveBeenCalledTimes(1);
    expect(engine.getStatus()).toBe('error');
  });
});
