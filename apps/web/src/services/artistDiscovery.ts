import type { ArtistSummary } from '@relax/shared-types';
import { toSharedTrack } from '@relax/local-music';
import { catalogService } from './catalogService';
import { useLocalMusicStore } from '../store/useLocalMusicStore';

export interface DiscoveredArtist extends ArtistSummary {
  hasAvailableMusic: boolean;
  source: 'live_catalogue' | 'local_library' | 'offline_suggestion';
}

interface CacheEntry {
  artists: DiscoveredArtist[];
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const artistCache = new Map<string, CacheEntry>();

export async function discoverArtistsForLanguages(
  languages: string[],
  query: string,
  signal?: AbortSignal,
  limit = 16,
): Promise<{ artists: DiscoveredArtist[]; isLive: boolean }> {
  const cleanQuery = query.trim();
  const cacheKey = `${languages.join(',').toLowerCase()}::${cleanQuery.toLowerCase()}::${limit}`;
  const cached = artistCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { artists: cached.artists, isLive: true };
  }

  const seenNames = new Map<string, DiscoveredArtist>();

  // 1. Include matching local library artists
  const localTracks = useLocalMusicStore.getState().tracks.map((r) => toSharedTrack(r));
  for (const track of localTracks) {
    for (const art of track.artists) {
      const key = art.name.trim().toLowerCase();
      if (!key) continue;
      if (cleanQuery && !key.includes(cleanQuery.toLowerCase())) continue;
      if (!seenNames.has(key)) {
        seenNames.set(key, {
          ...art,
          imageUrl: art.imageUrl ?? track.artworkUrl,
          hasAvailableMusic: true,
          source: 'local_library',
        });
      }
    }
  }

  // 2. Query authorized online music catalogue
  const searchTerms: string[] = [];
  if (cleanQuery) {
    searchTerms.push(
      languages.length > 0 ? `${cleanQuery} ${languages[0]} music` : `${cleanQuery} music`,
    );
  } else {
    for (const lang of languages.slice(0, 2)) {
      searchTerms.push(`${lang} official music`);
    }
  }

  let liveSucceeded = false;
  if (searchTerms.length > 0) {
    const responses = await Promise.allSettled(
      searchTerms.map((term) => catalogService.search(term, signal, 'online')),
    );
    if (signal?.aborted) {
      return { artists: [], isLive: false };
    }
    for (const res of responses) {
      if (res.status !== 'fulfilled') continue;
      liveSucceeded = true;
      for (const art of res.value.results.artists) {
        const key = art.name.trim().toLowerCase();
        if (!key) continue;
        if (!seenNames.has(key)) {
          seenNames.set(key, {
            ...art,
            hasAvailableMusic: true,
            source: 'live_catalogue',
          });
        }
      }
      for (const track of res.value.results.tracks) {
        for (const art of track.artists) {
          const key = art.name.trim().toLowerCase();
          if (!key) continue;
          if (!seenNames.has(key)) {
            seenNames.set(key, {
              ...art,
              imageUrl: art.imageUrl ?? track.artworkUrl,
              hasAvailableMusic: true,
              source: 'live_catalogue',
            });
          }
        }
      }
    }
  }

  const artists = Array.from(seenNames.values()).slice(0, limit);
  if (liveSucceeded && artists.length > 0) {
    artistCache.set(cacheKey, { artists, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return { artists, isLive: liveSucceeded && artists.length > 0 };
}
