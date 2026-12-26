import type { Track } from '@relax/shared-types';
import { filterTracksByLanguage } from './languageClassifier';

export interface ComposedHomeData {
  recentlyPlayed: Track[];
  madeForYou: Track[];
  discoverSomethingNew: Track[];
  newReleases: Track[];
}

export function normalizeTrackIdentity(track: Track): string {
  if (track.providerTrackId) {
    return `${track.providerId}:${track.providerTrackId}`.toLowerCase();
  }
  return track.id.toLowerCase();
}

export function normalizeRecordingKey(track: Track): string {
  const cleanTitle = track.title
    .toLowerCase()
    .replace(/[\(\[][^\)\]]*(?:official|video|audio|lyric|4k|hd)[^\)\]]*[\)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const primaryArtist = (track.artists[0]?.name ?? '').toLowerCase().trim();
  // Preserve distinct live/remix versions in the key so remixes aren't collapsed into originals
  const versionMatch = track.title.toLowerCase().match(/\b(remix|live|acoustic|instrumental|lofi|slowed)\b/);
  const versionTag = versionMatch ? `::${versionMatch[1]}` : '';
  return `${cleanTitle}::${primaryArtist}${versionTag}`;
}

export function composeHomeSections(params: {
  recentHistoryTracks: Track[];
  madeForYouTracks: Track[];
  weeklyDiscoveryTracks: Track[];
  discoverySectionTracks: Track[];
  preferredLanguages: string[];
  strictLanguageFiltering: boolean;
  hiddenTrackIds: string[];
  blockedArtistNames: string[];
}): ComposedHomeData {
  const seenIds = new Set<string>();
  const seenRecordings = new Set<string>();

  const hiddenSet = new Set(params.hiddenTrackIds);
  const blockedSet = new Set(params.blockedArtistNames.map((a) => a.trim().toLowerCase()));

  const isEligible = (track: Track): boolean => {
    if (hiddenSet.has(track.id)) return false;
    if (track.artists.some((a) => blockedSet.has(a.name.trim().toLowerCase()))) return false;
    const idKey = normalizeTrackIdentity(track);
    const recKey = normalizeRecordingKey(track);
    if (seenIds.has(idKey) || seenRecordings.has(recKey)) return false;
    return true;
  };

  const markSeen = (track: Track): void => {
    seenIds.add(normalizeTrackIdentity(track));
    seenRecordings.add(normalizeRecordingKey(track));
  };

  const applyLangFilter = (tracks: Track[]): Track[] => {
    if (!params.strictLanguageFiltering || params.preferredLanguages.length === 0) {
      return tracks;
    }
    return filterTracksByLanguage(
      tracks,
      params.preferredLanguages,
      true,
      params.hiddenTrackIds,
      params.blockedArtistNames,
    );
  };

  // 1. Recently Played (deduplicated from actual playback history)
  const recentlyPlayed: Track[] = [];
  for (const track of params.recentHistoryTracks) {
    if (!isEligible(track)) continue;
    markSeen(track);
    recentlyPlayed.push(track);
    if (recentlyPlayed.length >= 8) break;
  }

  // 2. Made For You (personalized tracks, excluding tracks already in Recently Played)
  const madeForYou: Track[] = [];
  for (const track of applyLangFilter(params.madeForYouTracks)) {
    if (!isEligible(track)) continue;
    markSeen(track);
    madeForYou.push(track);
    if (madeForYou.length >= 10) break;
  }

  // 3. Discover Something New (strictly excludes Recently Played & Made For You)
  const discoverSomethingNew: Track[] = [];
  for (const track of applyLangFilter(params.weeklyDiscoveryTracks)) {
    if (!isEligible(track)) continue;
    markSeen(track);
    discoverSomethingNew.push(track);
    if (discoverSomethingNew.length >= 10) break;
  }

  // 4. New Releases / Discovery feed (strictly excludes all above sections)
  const newReleases: Track[] = [];
  for (const track of applyLangFilter(params.discoverySectionTracks)) {
    if (!isEligible(track)) continue;
    markSeen(track);
    newReleases.push(track);
    if (newReleases.length >= 10) break;
  }

  return {
    recentlyPlayed,
    madeForYou,
    discoverSomethingNew,
    newReleases,
  };
}
