import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import { getSourceCapabilities } from '../services/sourceCapabilities';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

const localTrack: Track = {
  id: 'local:song-1',
  title: 'Night Drive',
  artists: [{ id: 'a1', name: 'RELAX Artist' }],
  durationMs: 210_000,
  sourceType: 'local',
  providerId: 'local',
  sourceUri: 'file:///storage/emulated/0/Music/night-drive.mp3',
  audioFormat: 'mp3',
  isPlayable: true,
};

const secondLocalTrack: Track = {
  id: 'local:song-2',
  title: 'Monochrome Echo',
  artists: [{ id: 'a2', name: 'RELAX Band' }],
  durationMs: 185_000,
  sourceType: 'local',
  providerId: 'local',
  sourceUri: 'file:///storage/emulated/0/Music/monochrome-echo.mp3',
  audioFormat: 'mp3',
  isPlayable: true,
};

const youtubeTrack: Track = {
  id: 'youtube:abc123',
  providerId: 'youtube',
  providerTrackId: 'abc123',
  title: 'YT Sample',
  artists: [{ id: 'yt1', name: 'Artist' }],
  durationMs: 200_000,
  sourceType: 'stream',
  sourceUri: 'https://www.youtube.com/watch?v=abc123',
  audioFormat: 'youtube_iframe',
  isPlayable: true,
};

describe('Mobile Native Background Playback Bridge & Lifecycle', () => {
  const mockPlugin = {
    play: vi.fn().mockResolvedValue(undefined),
    playQueue: vi.fn().mockResolvedValue(undefined),
    pause: vi.fn().mockResolvedValue(undefined),
    resume: vi.fn().mockResolvedValue(undefined),
    next: vi.fn().mockResolvedValue(undefined),
    previous: vi.fn().mockResolvedValue(undefined),
    seekTo: vi.fn().mockResolvedValue(undefined),
    setVolume: vi.fn().mockResolvedValue(undefined),
    setRepeatMode: vi.fn().mockResolvedValue(undefined),
    setShuffleMode: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    getPosition: vi.fn().mockResolvedValue({ positionMs: 12_000, durationMs: 210_000, isPlaying: true }),
    getSessionState: vi.fn().mockResolvedValue({
      hasActiveSession: true,
      isPlaying: true,
      isBuffering: false,
      trackId: 'local:song-1',
      currentIndex: 0,
      positionMs: 45_000,
      durationMs: 210_000,
    }),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn().mockResolvedValue(undefined) }),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        RelaxAudio: mockPlugin,
      },
    };
  });

  afterEach(() => {
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  });

  it('routes eligible local tracks through native RelaxAudio service instead of WebView audio', async () => {
    usePlayerShellStore.getState().selectTrack(localTrack);
    await vi.waitFor(() => {
      expect(mockPlugin.play).toHaveBeenCalledWith(
        expect.objectContaining({
          trackId: localTrack.id,
          url: localTrack.sourceUri,
          title: localTrack.title,
          artist: 'RELAX Artist',
          positionMs: 0,
        }),
      );
    });
  });

  it('routes collections through RelaxAudio.playQueue and forwards controls', async () => {
    usePlayerShellStore.getState().playCollection([localTrack, secondLocalTrack], 0);
    await vi.waitFor(() => {
      expect(mockPlugin.playQueue).toHaveBeenCalledWith(
        expect.objectContaining({
          startIndex: 0,
          tracks: expect.arrayContaining([
            expect.objectContaining({ id: localTrack.id }),
            expect.objectContaining({ id: secondLocalTrack.id }),
          ]),
        }),
      );
    });

    usePlayerShellStore.getState().seek(30_000);
    expect(mockPlugin.seekTo).toHaveBeenCalledWith({ positionMs: 30_000 });

    usePlayerShellStore.getState().setVolume(0.5);
    expect(mockPlugin.setVolume).toHaveBeenCalledWith({ volume: 0.5 });

    usePlayerShellStore.getState().toggleShuffle();
    expect(mockPlugin.setShuffleMode).toHaveBeenCalled();

    usePlayerShellStore.getState().cycleRepeat();
    expect(mockPlugin.setRepeatMode).toHaveBeenCalled();
  });

  it('keeps YouTube tracks on authorized foreground player and stops native audio', () => {
    const caps = getSourceCapabilities(youtubeTrack);
    expect(caps.mode).toBe('foreground_only');
    expect(caps.requiresForeground).toBe(true);
    expect(caps.supportsBackground).toBe(false);

    usePlayerShellStore.getState().selectTrack(youtubeTrack);
    expect(mockPlugin.stop).toHaveBeenCalled();
    expect(mockPlugin.play).not.toHaveBeenCalled();
  });
});
