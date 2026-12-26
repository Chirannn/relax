import { describe, expect, it } from 'vitest';
import type { Track } from '@relax/shared-types';
import { getSourceCapabilities } from '../services/sourceCapabilities';
import { classifyTrackLanguage, filterTracksByLanguage } from '../services/languageClassifier';
import { refreshActiveRoute } from '../services/refreshManager';
import { usePlayerShellStore } from '../store/usePlayerShellStore';
import { useRecommendationStore } from '../store/useRecommendationStore';

const makeTrack = (overrides: Partial<Track>): Track => ({
  id: overrides.id ?? 'trk-1',
  title: overrides.title ?? 'Sample Song',
  artists: overrides.artists ?? [{ id: 'art-1', name: 'Sample Artist' }],
  durationMs: 180000,
  sourceType: overrides.sourceType ?? 'stream',
  providerId: overrides.providerId ?? 'youtube',
  sourceUri: overrides.sourceUri ?? 'https://example.com/track.mp3',
  isPlayable: overrides.isPlayable ?? true,
  ...overrides,
});

describe('Source Capability Manager & Language Filtering', () => {
  it('classifies local tracks as native_background and YouTube tracks as foreground_only', () => {
    const localCaps = getSourceCapabilities(
      makeTrack({ id: 'loc-1', sourceType: 'local', providerId: 'local' }),
    );
    expect(localCaps.mode).toBe('native_background');
    expect(localCaps.supportsBackground).toBe(true);

    const ytCaps = getSourceCapabilities(
      makeTrack({
        id: 'youtube:abc12345678',
        providerId: 'youtube',
        providerTrackId: 'abc12345678',
        audioFormat: 'youtube_iframe',
      }),
    );
    expect(ytCaps.mode).toBe('foreground_only');
    expect(ytCaps.supportsBackground).toBe(false);
    expect(ytCaps.officialExternalUrl).toBe('https://www.youtube.com/watch?v=abc12345678');
  });

  it('enforces strict language filtering per profile and excludes unwanted providers', () => {
    const tamil = makeTrack({ id: 't1', title: 'தமிழ் பாடல்', providerId: 'youtube' });
    const english = makeTrack({ id: 'e1', title: 'Midnight City', providerId: 'youtube' });
    const hindi = makeTrack({ id: 'h1', title: 'Tum Hi Ho (Hindi)', providerId: 'youtube' });
    const punjabi = makeTrack({ id: 'p1', title: 'Bhangra Hit (Punjabi)', providerId: 'youtube' });
    const telugu = makeTrack({ id: 'te1', title: 'తెలుగు పాట', providerId: 'youtube' });
    const audius = makeTrack({ id: 'a1', title: 'Audius Track', providerId: 'audius' });
    const archive = makeTrack({ id: 'ia1', title: 'Archive Track', providerId: 'internet_archive' });

    const pool = [tamil, english, hindi, punjabi, telugu, audius, archive];

    // Profile A: Tamil + English
    const profileA = filterTracksByLanguage(pool, ['Tamil', 'English'], true);
    expect(profileA.map((t) => t.id)).toEqual(['t1', 'e1']);

    // Profile B: Hindi + Punjabi
    const profileB = filterTracksByLanguage(pool, ['Hindi', 'Punjabi'], true);
    expect(profileB.map((t) => t.id)).toEqual(['h1', 'p1']);

    // Profile C: Telugu + Malayalam
    const profileC = filterTracksByLanguage(pool, ['Telugu', 'Malayalam'], true);
    expect(profileC.map((t) => t.id)).toEqual(['te1']);
  });

  it('classifies Unicode script tracks with medium confidence', () => {
    const res = classifyTrackLanguage(makeTrack({ title: 'வணக்கம்' }));
    expect(res.language).toBe('Tamil');
    expect(res.confidence).toBe('medium');
  });

  it('preserves active playback state during targeted refresh and language preference changes', async () => {
    const track = makeTrack({ id: 'yt-keep', title: 'Keep Playing' });
    usePlayerShellStore.setState({
      currentTrack: track,
      isPlaying: true,
      status: 'playing',
      positionMs: 42000,
    });

    await refreshActiveRoute('/search');
    useRecommendationStore.getState().setPreferredLanguages(['Tamil', 'English']);

    const after = usePlayerShellStore.getState();
    expect(after.currentTrack?.id).toBe('yt-keep');
    expect(after.isPlaying).toBe(true);
    expect(after.positionMs).toBe(42000);
  });

  it('isolates playback state when switching profiles', () => {
    const trackA = makeTrack({ id: 'track-a', title: 'User A Track' });
    usePlayerShellStore.setState({
      currentTrack: trackA,
      isPlaying: true,
      status: 'playing',
      positionMs: 15000,
    });
    usePlayerShellStore.getState().persistSnapshotNow();

    usePlayerShellStore.getState().restoreForProfile('guest_isolated_test');
    const guestState = usePlayerShellStore.getState();
    expect(guestState.currentTrack).toBeNull();
    expect(guestState.isPlaying).toBe(false);
  });
});
