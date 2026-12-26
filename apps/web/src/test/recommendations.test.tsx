import { beforeEach, describe, expect, it } from 'vitest';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

describe('RELAX Phase 13 Offline Recommendations & Store', () => {
  beforeEach(() => {
    localStorage.clear();
    useRecommendationStore.getState().resetTasteProfile();
    useLocalMusicStore.setState({
      tracks: [
        {
          id: 'loc-1',
          fileName: 'a.mp3',
          filePath: 'a.mp3',
          fileSize: 1000,
          lastModified: 1,
          fingerprint: 'fp-1',
          format: 'mp3',
          metadata: { title: 'Echoes', artist: 'Monochrome', genre: 'Ambient', durationMs: 180000 },
          importedAt: 1,
          lastScannedAt: 1,
          isAvailable: true,
          isFavorite: true,
          hiddenAsDuplicate: false,
          playCount: 3,
        },
        {
          id: 'loc-2',
          fileName: 'b.mp3',
          filePath: 'b.mp3',
          fileSize: 1000,
          lastModified: 1,
          fingerprint: 'fp-2',
          format: 'mp3',
          metadata: { title: 'Silence', artist: 'Monochrome', genre: 'Ambient', durationMs: 200000 },
          importedAt: 1,
          lastScannedAt: 1,
          isAvailable: true,
          isFavorite: false,
          hiddenAsDuplicate: false,
          playCount: 0,
        },
      ],
    });
  });

  it('generates offline Daily Mixes and Made for You from local tracks and honors hideTrack', () => {
    const store = useRecommendationStore.getState();
    store.recordEvent({
      eventId: 'ev-loc-1',
      trackId: 'loc-1',
      artistNames: ['Monochrome'],
      genres: ['Ambient'],
      sourceType: 'local',
      eventType: 'TRACK_COMPLETED',
      listenedMs: 180000,
      durationMs: 180000,
      timestamp: Date.now(),
    });
    store.refreshRecommendations();

    const state = useRecommendationStore.getState();
    expect(state.madeForYou.length).toBeGreaterThan(0);
    expect(state.dailyMixes.length).toBeGreaterThan(0);
    expect(state.dailyMixes[0].isOfflineCapable).toBe(true);

    store.hideTrack('loc-2');
    expect(useRecommendationStore.getState().madeForYou.some((m) => m.track.id === 'loc-2')).toBe(false);
  });

  it('does not include random discovery songs when user has no taste signals', () => {
    useLocalMusicStore.setState({ tracks: [] });
    const store = useRecommendationStore.getState();
    store.resetTasteProfile();
    store.refreshRecommendations();
    expect(useRecommendationStore.getState().dailyMixes).toEqual([]);
  });
});
