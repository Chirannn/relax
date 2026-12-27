import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import { MixAndRadioGenerator, createEmptyTasteProfile } from '@relax/recommendation-engine';
import { buildIntelligentMixQueue, usePlayerShellStore } from '../store/usePlayerShellStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

function makeTrack(id: string, artist: string, language = 'Tamil', isPlayable = true): Track & { language: string } {
  return {
    id,
    title: `Song ${id}`,
    artists: [{ id: `art-${artist}`, name: artist }],
    durationMs: 180_000,
    sourceType: 'local',
    providerId: 'local',
    sourceUri: `file:///music/${id}.mp3`,
    audioFormat: 'mp3',
    language,
    genre: 'Melody',
    isPlayable,
  };
}

describe('Single Personalized Daily Mix & Intelligent Shuffle', () => {
  afterEach(() => {
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
    vi.restoreAllMocks();
  });

  it('generates exactly one Daily Mix titled "Daily Mix" with "Made for you" and no numbered mixes', () => {
    const gen = new MixAndRadioGenerator();
    const profile = createEmptyTasteProfile();
    profile.artistAffinities['Anirudh'] = 5;
    profile.languageAffinities['Tamil'] = 5;

    const pool = [
      makeTrack('t1', 'Anirudh', 'Tamil'),
      makeTrack('t2', 'A. R. Rahman', 'Tamil'),
      makeTrack('t3', 'Yuvan', 'Tamil'),
      makeTrack('t3', 'Yuvan', 'Tamil'), // duplicate
      makeTrack('t4', 'Hindi Artist', 'Hindi'),
      makeTrack('t5', 'Unplayable', 'Tamil', false),
    ];

    const mixes = gen.generateDailyMixes(pool, profile, new Set(), true, {
      preferredLanguages: ['Tamil'],
      favoriteArtists: ['Anirudh'],
      strictLanguageFiltering: true,
    });

    expect(mixes).toHaveLength(1);
    expect(mixes[0].title).toBe('Daily Mix');
    expect(mixes[0].subtitle).toBe('Made for you');
    expect(mixes[0].title).not.toMatch(/Daily Mix \d/);
    const ids = mixes[0].tracks.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('t4');
    expect(ids).not.toContain('t5');
  });

  it('handles empty and single-track collections safely', () => {
    expect(buildIntelligentMixQueue([], null, null)).toEqual([]);
    const single = makeTrack('solo', 'Anirudh');
    expect(buildIntelligentMixQueue([single], null, null)).toEqual([single]);
  });

  it('shuffles entire collection, avoids repeating starting track, and preserves global shuffle setting', () => {
    const tracks = Array.from({ length: 12 }, (_, i) => makeTrack(`m${i + 1}`, `Artist ${i % 4}`));
    usePlayerShellStore.setState({ shuffle: false, repeatMode: 'one', currentTrack: null });

    usePlayerShellStore.getState().playShuffledMix(tracks);
    const firstRunStart = usePlayerShellStore.getState().currentTrack?.id;
    const firstQueueIds = [
      firstRunStart,
      ...usePlayerShellStore.getState().queue.map((q) => q.track.id),
    ];

    expect(firstRunStart).toBeTruthy();
    expect(firstQueueIds).toHaveLength(12);
    expect(new Set(firstQueueIds).size).toBe(12);
    expect(usePlayerShellStore.getState().shuffle).toBe(false);
    expect(usePlayerShellStore.getState().repeatMode).toBe('off');

    usePlayerShellStore.getState().playShuffledMix(tracks);
    const secondRunStart = usePlayerShellStore.getState().currentTrack?.id;
    expect(secondRunStart).toBeTruthy();
    expect(secondRunStart).not.toBe(firstRunStart);
  });

  it('routes Daily Mix shuffled queue to native Android RelaxAudio.playQueue when native runtime is active', async () => {
    const mockPlayQueue = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        RelaxAudio: {
          play: vi.fn().mockResolvedValue(undefined),
          playQueue: mockPlayQueue,
          pause: vi.fn().mockResolvedValue(undefined),
          resume: vi.fn().mockResolvedValue(undefined),
          seekTo: vi.fn().mockResolvedValue(undefined),
          setVolume: vi.fn().mockResolvedValue(undefined),
          setRepeatMode: vi.fn().mockResolvedValue(undefined),
          setShuffleMode: vi.fn().mockResolvedValue(undefined),
          stop: vi.fn().mockResolvedValue(undefined),
          getPosition: vi.fn().mockResolvedValue({ positionMs: 0, durationMs: 180_000, isPlaying: true }),
        },
      },
    };

    const tracks = [makeTrack('n1', 'A'), makeTrack('n2', 'B'), makeTrack('n3', 'C')];
    usePlayerShellStore.getState().playShuffledMix(tracks);

    await vi.waitFor(() => {
      expect(mockPlayQueue).toHaveBeenCalledWith(
        expect.objectContaining({
          startIndex: 0,
          tracks: expect.arrayContaining([
            expect.objectContaining({ id: 'n1' }),
            expect.objectContaining({ id: 'n2' }),
            expect.objectContaining({ id: 'n3' }),
          ]),
        }),
      );
    });
  });

  it('maintains separate recommendations across user profiles', async () => {
    await useRecommendationStore.getState().loadForProfile('usr_tamil', false);
    useRecommendationStore.getState().setPreferredLanguages(['Tamil']);
    await useRecommendationStore.getState().loadForProfile('usr_hindi', false);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual([]);
  });
});
