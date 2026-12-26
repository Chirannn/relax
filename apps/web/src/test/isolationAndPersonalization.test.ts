import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import { catalogService } from '../services/catalogService';
import { discoverArtistsForLanguages } from '../services/artistDiscovery';
import { useAppShellStore } from '../store/useAppShellStore';
import { useAuthStore } from '../store/useAuthStore';
import { useRecommendationStore } from '../store/useRecommendationStore';
import { useStartupStore } from '../store/useStartupStore';
import { streamingApiClient } from '../store/useStreamingStore';

const makeTrack = (id: string, title: string, artist: string, genre: string): Track => ({
  id,
  title,
  artists: [{ id: `art:${artist}`, name: artist }],
  durationMs: 200000,
  genre,
  sourceType: 'stream',
  providerId: 'youtube',
  sourceUri: `https://www.youtube.com/watch?v=${id}`,
  isPlayable: true,
});

describe('3-Profile Complete Data Isolation, Stale Response Guard & Dynamic Artist Discovery', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('isolates Profile A, Profile B, and Profile C across preferences, history, autoplay, and searchHistory', async () => {
    // Profile A: Tamil & English / Anirudh & The Weeknd / Melody & Pop
    useAppShellStore.getState().setActiveProfileId('usr_profile_a');
    await useRecommendationStore.getState().loadForProfile('usr_profile_a', false);
    useRecommendationStore.getState().setPreferredLanguages(['Tamil', 'English']);
    useRecommendationStore.getState().setFavoriteArtists(['Anirudh', 'The Weeknd']);
    useRecommendationStore.getState().setPreferredGenres(['Melody', 'Pop']);
    useRecommendationStore.getState().setAutoplayEnabled(false);
    useRecommendationStore.getState().completeOnboarding();
    useRecommendationStore.getState().recordTrackPlay(makeTrack('a1', 'தமிழ் மெலடி', 'Anirudh', 'Melody'));
    useAppShellStore.getState().addSearchHistory('Anirudh');

    // Profile B: Hindi & Punjabi / Arijit Singh & Diljit Dosanjh / Romantic & Hip-Hop
    useAppShellStore.getState().setActiveProfileId('usr_profile_b');
    await useRecommendationStore.getState().loadForProfile('usr_profile_b', false);
    expect(useRecommendationStore.getState().onboardingCompleted).toBe(false);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual([]);
    expect(useRecommendationStore.getState().playedTracks).toEqual([]);
    expect(useRecommendationStore.getState().autoplayEnabled).toBe(true);
    expect(useAppShellStore.getState().searchHistory).toEqual([]);

    useRecommendationStore.getState().setPreferredLanguages(['Hindi', 'Punjabi']);
    useRecommendationStore.getState().setFavoriteArtists(['Arijit Singh', 'Diljit Dosanjh']);
    useRecommendationStore.getState().setPreferredGenres(['Romantic', 'Hip-Hop']);
    useRecommendationStore.getState().completeOnboarding();
    useRecommendationStore.getState().recordTrackPlay(makeTrack('b1', 'Tum Hi Ho (Hindi)', 'Arijit Singh', 'Romantic'));
    useAppShellStore.getState().addSearchHistory('Arijit Singh');

    // Profile C: Telugu & Malayalam / Thaman S & Sushin Shyam / Film Music & Melody
    useAppShellStore.getState().setActiveProfileId('usr_profile_c');
    await useRecommendationStore.getState().loadForProfile('usr_profile_c', false);
    expect(useRecommendationStore.getState().onboardingCompleted).toBe(false);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual([]);
    useRecommendationStore.getState().setPreferredLanguages(['Telugu', 'Malayalam']);
    useRecommendationStore.getState().setFavoriteArtists(['Thaman S', 'Sushin Shyam']);
    useRecommendationStore.getState().setPreferredGenres(['Film Music', 'Melody']);
    useRecommendationStore.getState().completeOnboarding();

    // Switch back to Profile A and verify zero contamination from B or C
    useAppShellStore.getState().setActiveProfileId('usr_profile_a');
    await useRecommendationStore.getState().loadForProfile('usr_profile_a', false);
    expect(useRecommendationStore.getState().preferredLanguages).toEqual(['Tamil', 'English']);
    expect(useRecommendationStore.getState().favoriteArtists).toEqual(['Anirudh', 'The Weeknd']);
    expect(useRecommendationStore.getState().autoplayEnabled).toBe(false);
    expect(useRecommendationStore.getState().playedTracks.map((t) => t.id)).toEqual(['a1']);
    expect(useAppShellStore.getState().searchHistory).toEqual(['Anirudh']);
  });

  it('prevents stale delayed network responses from overwriting a newly switched profile', async () => {
    let resolveDelayed!: (val: Awaited<ReturnType<typeof streamingApiClient.getMusicPreferences>>) => void;
    vi.spyOn(streamingApiClient, 'getMusicPreferences').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDelayed = resolve;
        }),
    );

    const pA = useRecommendationStore.getState().loadForProfile('usr_slow_a', true);
    // Switch to Profile B before Profile A's network call resolves
    await useRecommendationStore.getState().loadForProfile('usr_fast_b', false);

    resolveDelayed({
      onboardingCompleted: true,
      onboardingVersion: 1,
      onboardingCurrentStep: 3,
      onboardingCompletedAt: null,
      preferredLanguages: ['Hindi'],
      primaryLanguage: 'Hindi',
      favoriteArtists: ['Arijit Singh'],
      preferredGenres: ['Romantic'],
      strictLanguageFiltering: true,
      preferencesUpdatedAt: null,
    });
    await pA;

    expect(useRecommendationStore.getState().activeProfileId).toBe('usr_fast_b');
    expect(useRecommendationStore.getState().preferredLanguages).toEqual([]);
  });

  it('prompts for reauthentication when a previously authenticated session expires', async () => {
    localStorage.setItem('relax.lastAuthUserId.v1', 'usr_expired_1');
    localStorage.setItem('relax.guestSessionChosen.v1', 'true');
    vi.spyOn(streamingApiClient, 'getMe').mockRejectedValue(new Error('401 Unauthorized'));
    useAuthStore.setState({ status: 'guest', user: null });

    await useStartupStore.getState().runStartup({ skipSplashDelay: true });
    expect(useStartupStore.getState().state).toBe('AUTHENTICATION_REQUIRED');
  });

  it('discovers artists dynamically from the live catalogue and deduplicates results', async () => {
    vi.spyOn(catalogService, 'search').mockResolvedValue({
      providerConnected: true,
      localIndexedCount: 0,
      failedProviders: [],
      intent: 'general',
      didYouMean: null,
      topResult: null,
      results: {
        tracks: [makeTrack('t1', 'தமிழ்', 'Anirudh Ravichander', 'Melody')],
        albums: [],
        artists: [
          { id: 'art-anirudh', name: 'Anirudh Ravichander', imageUrl: 'https://img.test/ani.jpg' },
          { id: 'art-arr', name: 'A. R. Rahman', imageUrl: 'https://img.test/arr.jpg' },
          { id: 'lbl-sony', name: 'Sony Music South' },
          { id: 'lbl-divo', name: 'Divo Music' },
          { id: 'lbl-tseries', name: 'T-Series Tamil' },
          { id: 'lbl-kbs', name: 'KBSMusicLabel' },
          { id: 'lbl-think', name: 'Think Music India' },
          { id: 'lbl-saregama', name: 'Saregama' },
          { id: 'lbl-lahari', name: 'Lahari Music' },
        ],
        playlists: [],
        genres: [],
      },
    });

    const res = await discoverArtistsForLanguages(['Tamil'], '');
    expect(res.isLive).toBe(true);
    expect(res.artists.map((a) => a.name)).toEqual(['Anirudh Ravichander', 'A. R. Rahman']);
  });
});
