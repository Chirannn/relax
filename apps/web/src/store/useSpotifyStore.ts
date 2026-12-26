import { create } from 'zustand';
import type { Track } from '@relax/shared-types';
import { streamingApiClient } from './useStreamingStore';

export interface SpotifyReleaseItem {
  id: string;
  spotifyId: string;
  title: string;
  albumType: string;
  editionType: string;
  releaseDate?: string | null;
  totalTracks?: number;
  artistName?: string | null;
  artists?: Array<{ id?: string; name?: string }>;
  images: Array<{ url?: string }>;
}

export interface SpotifyStatusInfo {
  clientIdConfigured: boolean;
  clientSecretConfigured: boolean;
  oauthConnected: boolean;
  subscriptionTier: 'premium' | 'free' | 'unknown';
  displayName?: string | null;
  market: string;
  scopes: string[];
  lastRefreshAt?: number | null;
  rateLimitedUntil?: number | null;
}

interface SpotifyStoreState {
  status: SpotifyStatusInfo | null;
  market: string;
  newReleases: SpotifyReleaseItem[];
  followedReleases: SpotifyReleaseItem[];
  searchTracks: Track[];
  searchTotal: number;
  searchOffset: number;
  searchHasMore: boolean;
  lastNewReleasesRefreshAt: number | null;
  autoRefreshIntervalMs: number;
  loading: boolean;
  error: string | null;

  refreshStatus: () => Promise<void>;
  setMarket: (market: string) => void;
  startOAuthLogin: () => Promise<string | null>;
  disconnectAccount: () => Promise<void>;
  fetchNewReleases: (opts?: { refresh?: boolean; offset?: number }) => Promise<void>;
  fetchFollowedReleases: () => Promise<void>;
  searchCatalog: (query: string, append?: boolean) => Promise<void>;
}

export const useSpotifyStore = create<SpotifyStoreState>((set, get) => ({
  status: null,
  market: 'IN',
  newReleases: [],
  followedReleases: [],
  searchTracks: [],
  searchTotal: 0,
  searchOffset: 0,
  searchHasMore: false,
  lastNewReleasesRefreshAt: null,
  autoRefreshIntervalMs: 300_000, // 5 minutes rate-limit-safe refresh
  loading: false,
  error: null,

  refreshStatus: async () => {
    try {
      const status = await streamingApiClient.getSpotifyStatus();
      set({ status, error: null });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Unable to check Spotify status',
      });
    }
  },

  setMarket: (market) => set({ market: market.toUpperCase() }),

  startOAuthLogin: async () => {
    try {
      const redirectUri =
        typeof window !== 'undefined'
          ? `${window.location.origin}/settings`
          : 'http://127.0.0.1:8000/settings';
      const { authorizeUrl } = await streamingApiClient.startSpotifyPkce(redirectUri);
      return authorizeUrl;
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to start Spotify OAuth',
      });
      return null;
    }
  },

  disconnectAccount: async () => {
    try {
      await streamingApiClient.disconnectSpotify();
      await get().refreshStatus();
      set({ followedReleases: [], error: null });
    } catch (err) {
      set({
        error: err instanceof Error ? err.message : 'Failed to disconnect Spotify',
      });
    }
  },

  fetchNewReleases: async (opts) => {
    const now = Date.now();
    const last = get().lastNewReleasesRefreshAt;
    if (
      !opts?.refresh &&
      !opts?.offset &&
      last &&
      now - last < get().autoRefreshIntervalMs &&
      get().newReleases.length > 0
    ) {
      return;
    }

    set({ loading: true, error: null });
    try {
      const res = await streamingApiClient.getSpotifyNewReleases({
        market: get().market,
        limit: 20,
        offset: opts?.offset ?? 0,
        refresh: Boolean(opts?.refresh),
      });
      const items = Array.isArray(res?.items) ? res.items : [];
      set({
        newReleases:
          opts?.offset && opts.offset > 0
            ? [...get().newReleases, ...items]
            : items,
        lastNewReleasesRefreshAt: Date.now(),
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Spotify new releases unavailable',
      });
    }
  },

  fetchFollowedReleases: async () => {
    try {
      const res = await streamingApiClient.getSpotifyFollowedReleases(get().market);
      set({ followedReleases: Array.isArray(res?.items) ? res.items : [] });
    } catch {
      // Requires user OAuth; keep quiet if unauthenticated
    }
  },

  searchCatalog: async (query, append = false) => {
    const clean = query.trim();
    if (!clean) return;
    const offset = append ? get().searchOffset + 20 : 0;
    set({ loading: true, error: null });
    try {
      const res = await streamingApiClient.searchSpotifyCatalog({
        q: clean,
        market: get().market,
        limit: 20,
        offset,
      });
      const tracks = Array.isArray(res?.tracks) ? res.tracks : [];
      set({
        searchTracks: append ? [...get().searchTracks, ...tracks] : tracks,
        searchTotal: res?.total ?? tracks.length,
        searchOffset: res?.offset ?? offset,
        searchHasMore: Boolean(res?.hasMore),
        loading: false,
      });
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : 'Spotify search unavailable',
      });
    }
  },
}));
