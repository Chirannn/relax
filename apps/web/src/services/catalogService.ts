import { RelaxApiClient } from '@relax/api-client';
import { toSharedTrack } from '@relax/local-music';
import type {
  AlbumDetail,
  ArtistDetail,
  HealthResponse,
  PlaylistDetail,
  SearchResults,
  Track,
} from '@relax/shared-types';
import { useLibraryStore } from '../store/useLibraryStore';
import { localMusicService } from '../store/useLocalMusicStore';
import {
  deduplicateRankedTracks,
  findDidYouMean,
  parseSearchQuery,
  scoreTrackRelevance,
  type SearchIntent,
} from './searchEngine';
import { classifyEntityName, isEligibleMusicArtist } from './artistClassifier';
import { getApiBaseUrl } from '../config/apiBaseUrl';

const apiBaseUrl = getApiBaseUrl();
const apiClient = new RelaxApiClient(apiBaseUrl);

export interface SearchResponse {
  providerConnected: boolean;
  localIndexedCount: number;
  failedProviders: string[];
  intent: SearchIntent;
  didYouMean: string | null;
  topResult: Track | null;
  results: SearchResults;
}

export const catalogService = {
  async getBackendHealth(): Promise<HealthResponse> {
    return apiClient.getHealth();
  },

  async search(
    query: string,
    signal?: AbortSignal,
    sourceFilter: 'all' | 'local' | 'online' = 'all',
    providerId = 'youtube'
  ): Promise<SearchResponse> {
    if (providerId !== 'youtube') throw new Error('Only YouTube is available online.');
    const parsed = parseSearchQuery(query);
    await localMusicService.init();
    const allLocal = localMusicService.getAllTracks().map((r) => toSharedTrack(r));

    const libState = useLibraryStore.getState();
    const likedIds = new Set(libState.likedTracks.map((t) => t.id));

    let onlineTracks: Track[] = [];
    let failedProviders: string[] = [];
    let onlineReachable = false;

    const shouldQueryOnline =
      sourceFilter !== 'local' && parsed.operators.source !== 'local' && (parsed.freeText || query);

    if (shouldQueryOnline) {
      try {
        const online = await apiClient.searchStreaming(parsed.freeText || query, {
          limit: 15, signal, providerId,
        });
        if (sourceFilter === 'online' && online.failedProviders?.includes(providerId)) {
          throw new Error('This provider could not complete your search. Try again or choose another source.');
        }
        onlineTracks = online.tracks.filter((track) =>
          track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe');
        failedProviders = online.failedProviders;
        onlineReachable = true;
      } catch (error) {
        if (sourceFilter === 'online') throw error;
        onlineReachable = false;
      }
    }

    const rawPool =
      sourceFilter === 'local'
        ? allLocal
        : sourceFilter === 'online'
          ? onlineTracks
          : [...allLocal, ...onlineTracks];

    const scored = rawPool
      .map((track) => ({ track, score: scoreTrackRelevance(track, parsed, likedIds) }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const rankedTracks = deduplicateRankedTracks(scored.map((s) => s.track));

    const vocabulary = [
      ...allLocal.map((t) => t.title),
      ...allLocal.flatMap((t) => t.artists.map((a) => a.name)),
      ...libState.playlists.map((p) => p.title),
    ];
    const didYouMean =
      rankedTracks.length === 0 && parsed.freeText ? findDidYouMean(parsed.freeText, vocabulary) : null;

    const albumsMap = new Map<string, { id: string; title: string; artworkUrl?: string }>();
    const artistsMap = new Map<string, { id: string; name: string }>();
    const genresSet = new Set<string>();

    for (const t of rankedTracks) {
      if (t.album) albumsMap.set(t.album.id, t.album);
      for (const a of t.artists) {
        if (isEligibleMusicArtist(classifyEntityName(a.name))) {
          artistsMap.set(a.id, a);
        }
      }
      if (t.genre) genresSet.add(t.genre);
    }

    return {
      providerConnected: allLocal.length > 0 || onlineReachable,
      localIndexedCount: allLocal.length,
      failedProviders,
      intent: parsed.intent,
      didYouMean,
      topResult: rankedTracks[0] ?? null,
      results: {
        tracks: rankedTracks,
        albums: [...albumsMap.values()],
        artists: [...artistsMap.values()],
        playlists: [],
        genres: [...genresSet],
      },
    };
  },

  async getAlbum(_id: string): Promise<AlbumDetail | null> {
    return null;
  },

  async getArtist(_id: string): Promise<ArtistDetail | null> {
    return null;
  },

  async getPlaylist(_id: string): Promise<PlaylistDetail | null> {
    return null;
  },
};
