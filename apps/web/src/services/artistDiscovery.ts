import type { ArtistSummary } from '@relax/shared-types';
import { toSharedTrack } from '@relax/local-music';
import { catalogService } from './catalogService';
import { useLocalMusicStore } from '../store/useLocalMusicStore';
import {
  classifyEntityName,
  isEligibleMusicArtist,
  type EntityClassification,
} from './artistClassifier';

export interface DiscoveredArtist extends ArtistSummary {
  hasAvailableMusic: boolean;
  entityType?: EntityClassification;
  source: 'musicbrainz' | 'verified_catalog' | 'live_catalogue' | 'local_library' | 'offline_suggestion';
}

interface CacheEntry {
  artists: DiscoveredArtist[];
  isLive: boolean;
  expiresAt: number;
}

import { getApiBaseUrl } from '../config/apiBaseUrl';

const CACHE_TTL_MS = 5 * 60 * 1000;
const artistCache = new Map<string, CacheEntry>();

const apiBaseUrl = getApiBaseUrl();

interface BackendDiscoverResponse {
  artists: Array<{
    id: string;
    name: string;
    entityType?: EntityClassification;
    languages?: string[];
    imageUrl?: string | null;
    verified?: boolean;
    source?: string;
  }>;
  isLive: boolean;
}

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
    return { artists: cached.artists, isLive: cached.isLive };
  }

  const seenNames = new Map<string, DiscoveredArtist>();

  // 1. Include matching local library artists (filtered by entity classifier)
  const localTracks = useLocalMusicStore.getState().tracks.map((r) => toSharedTrack(r));
  for (const track of localTracks) {
    for (const art of track.artists) {
      const cls = classifyEntityName(art.name);
      if (!isEligibleMusicArtist(cls)) continue;
      const key = art.name.trim().toLowerCase();
      if (!key) continue;
      if (cleanQuery && !key.includes(cleanQuery.toLowerCase())) continue;
      if (!seenNames.has(key)) {
        seenNames.set(key, {
          ...art,
          imageUrl: art.imageUrl ?? track.artworkUrl,
          entityType: cls,
          hasAvailableMusic: true,
          source: 'local_library',
        });
      }
    }
  }

  // 2. Query backend authorized MusicBrainz + verified artist discovery endpoint
  let liveSucceeded = false;
  try {
    const params = new URLSearchParams({
      languages: languages.join(','),
      q: cleanQuery,
      limit: String(limit),
    });
    const resp = await fetch(`${apiBaseUrl}/streaming/artists/discover?${params.toString()}`, {
      signal,
    });
    if (resp.ok) {
      const data = (await resp.json()) as BackendDiscoverResponse;
      if (Array.isArray(data.artists) && data.artists.length > 0) {
        liveSucceeded = Boolean(data.isLive) || data.artists.some((a) => a.verified);
        for (const art of data.artists) {
          const cls = art.entityType ?? classifyEntityName(art.name);
          if (!isEligibleMusicArtist(cls)) continue;
          const key = art.name.trim().toLowerCase();
          if (!key) continue;
          if (!seenNames.has(key)) {
            seenNames.set(key, {
              id: art.id,
              name: art.name,
              imageUrl: art.imageUrl ?? undefined,
              entityType: cls,
              hasAvailableMusic: true,
              source:
                art.source === 'musicbrainz'
                  ? 'musicbrainz'
                  : art.source === 'verified_catalog'
                    ? 'verified_catalog'
                    : 'live_catalogue',
            });
          }
        }
      }
    }
  } catch {
    if (signal?.aborted) {
      return { artists: [], isLive: false };
    }
  }

  // 3. Fallback to catalogService.search (also used in offline/mocked test environments),
  //    filtering out all record labels, distributors, publishers, and YouTube channels.
  if (seenNames.size < limit) {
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
          const cls = classifyEntityName(art.name);
          if (!isEligibleMusicArtist(cls)) continue;
          const key = art.name.trim().toLowerCase();
          if (!key) continue;
          if (!seenNames.has(key)) {
            seenNames.set(key, {
              ...art,
              entityType: cls,
              hasAvailableMusic: true,
              source: 'live_catalogue',
            });
          }
        }
        for (const track of res.value.results.tracks) {
          for (const art of track.artists) {
            const cls = classifyEntityName(art.name);
            if (!isEligibleMusicArtist(cls)) continue;
            const key = art.name.trim().toLowerCase();
            if (!key) continue;
            if (!seenNames.has(key)) {
              seenNames.set(key, {
                ...art,
                imageUrl: art.imageUrl,
                entityType: cls,
                hasAvailableMusic: true,
                source: 'live_catalogue',
              });
            }
          }
        }
      }
    }
  }

  const artists = Array.from(seenNames.values()).slice(0, limit);
  if (liveSucceeded && artists.length > 0) {
    artistCache.set(cacheKey, { artists, isLive: true, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return { artists, isLive: liveSucceeded && artists.length > 0 };
}
