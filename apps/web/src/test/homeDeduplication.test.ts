import type { Track } from '@relax/shared-types';
import { describe, expect, it } from 'vitest';
import { composeHomeSections } from '../services/homeCompositionService';

function makeTrack(id: string, title: string, artist: string, providerTrackId?: string): Track {
  return {
    id,
    title,
    artists: [{ id: `art-${artist}`, name: artist }],
    durationMs: 210000,
    sourceType: 'stream',
    providerId: 'youtube',
    providerTrackId: providerTrackId ?? id,
    audioFormat: 'youtube_iframe',
    streamType: 'full',
    supportedQualities: ['auto'],
    sourceUri: `https://www.youtube.com/embed/${id}`,
    isPlayable: true,
    genre: 'Tamil Melody',
  };
}

describe('HomePage Centralized Deduplication Composition', () => {
  it('prevents duplicate tracks across Recently Played, Made For You, Discover Something New, and New Releases', () => {
    const tRecent = makeTrack('yt:1', 'Hukum', 'Anirudh Ravichander', 'vid1');
    const tMade = makeTrack('yt:2', 'Vennilave', 'A. R. Rahman', 'vid2');
    const tRemix = makeTrack('yt:2b', 'Vennilave (Remix)', 'A. R. Rahman', 'vid2b');
    const tDiscover = makeTrack('yt:3', 'Munbe Vaa', 'A. R. Rahman', 'vid3');
    const tNew = makeTrack('yt:4', 'Naa Ready', 'Anirudh Ravichander', 'vid4');

    const result = composeHomeSections({
      recentHistoryTracks: [tRecent],
      madeForYouTracks: [tRecent, tMade, tRemix],
      weeklyDiscoveryTracks: [tMade, tDiscover],
      discoverySectionTracks: [tRecent, tMade, tDiscover, tNew],
      preferredLanguages: ['Tamil'],
      strictLanguageFiltering: false,
      hiddenTrackIds: [],
      blockedArtistNames: [],
    });

    expect(result.recentlyPlayed.map((t) => t.id)).toEqual(['yt:1']);
    expect(result.madeForYou.map((t) => t.id)).toEqual(['yt:2', 'yt:2b']);
    expect(result.discoverSomethingNew.map((t) => t.id)).toEqual(['yt:3']);
    expect(result.newReleases.map((t) => t.id)).toEqual(['yt:4']);
  });
});
