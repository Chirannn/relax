import { create } from 'zustand';
import type {
  DiscoveryFeedSectionResponse,
  DiscoveryPreferences,
  ExploreTaxonomyResponse,
} from '@relax/api-client';
import { toSharedTrack } from '@relax/local-music';
import { localMusicService } from './useLocalMusicStore';
import { playbackController } from './usePlayerShellStore';
import { streamingApiClient } from './useStreamingStore';

const DEFAULT_TAXONOMY: ExploreTaxonomyResponse = {
  genres: ['Electronic', 'Ambient', 'Lo-fi', 'Pop', 'Rock', 'Hip-Hop', 'Classical', 'Jazz', 'Indie'],
  moods: ['Relax', 'Chill', 'Focus', 'Study', 'Sleep', 'Workout', 'Night', 'Meditation', 'Peaceful'],
  indianLanguages: ['Tamil', 'Hindi', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Punjabi'],
  internationalLanguages: ['English', 'Korean', 'Japanese', 'Spanish', 'French', 'Arabic'],
  regions: ['Global', 'India', 'North America', 'Europe', 'East Asia'],
};

const DEFAULT_PREFS: DiscoveryPreferences = {
  preferredLanguages: [],
  preferredRegions: [],
  preferredGenres: [],
  allowExplicit: true,
  indieDiscovery: true,
  localDiscovery: true,
  hiddenTrackIds: [],
  hiddenArtistIds: [],
};

export interface DiscoveryStore {
  homeSections: DiscoveryFeedSectionResponse[];
  homeLoading: boolean;
  homeError: string | null;
  taxonomy: ExploreTaxonomyResponse;
  trendingSection: DiscoveryFeedSectionResponse | null;
  categorySection: DiscoveryFeedSectionResponse | null;
  categoryLoading: boolean;
  preferences: DiscoveryPreferences;
  activeRadioLabel: string | null;

  loadHomeDiscovery: (refresh?: boolean) => Promise<void>;
  loadExploreData: () => Promise<void>;
  loadCategory: (category: 'genres' | 'moods' | 'languages', value: string) => Promise<void>;
  startRadio: (seedType: string, seedValue: string) => Promise<void>;
  exitRadio: () => void;
  hideTrack: (trackId: string) => Promise<void>;
  updatePreferences: (prefs: DiscoveryPreferences) => Promise<void>;
  resetPreferences: () => Promise<void>;
}

export const useDiscoveryStore = create<DiscoveryStore>((set, get) => ({
  homeSections: [],
  homeLoading: false,
  homeError: null,
  taxonomy: DEFAULT_TAXONOMY,
  trendingSection: null,
  categorySection: null,
  categoryLoading: false,
  preferences: DEFAULT_PREFS,
  activeRadioLabel: null,

  loadHomeDiscovery: async (refresh = false) => {
    set({ homeLoading: true, homeError: null });
    try {
      const sections = await streamingApiClient.getDiscoveryHome(refresh);
      set({ homeSections: Array.isArray(sections) ? sections : [], homeLoading: false });
    } catch (err) {
      set({
        homeLoading: false,
        homeError: err instanceof Error ? err.message : 'Discovery service offline.',
      });
    }
  },

  loadExploreData: async () => {
    try {
      const [taxonomy, trending] = await Promise.all([
        streamingApiClient.getExploreTaxonomy(),
        streamingApiClient.getTrendingDiscovery('week', undefined, 15),
      ]);
      set({
        taxonomy: taxonomy && Array.isArray(taxonomy.genres) ? taxonomy : DEFAULT_TAXONOMY,
        trendingSection: trending && Array.isArray(trending.tracks) ? trending : null,
      });
    } catch {
      // Keep fallback taxonomy and empty trending when backend is offline
    }
  },

  loadCategory: async (category, value) => {
    set({ categoryLoading: true });
    try {
      const section = await streamingApiClient.getCategoryDiscovery(category, value, 12);
      set({ categorySection: section, categoryLoading: false });
    } catch {
      set({ categoryLoading: false });
    }
  },

  startRadio: async (seedType, seedValue) => {
    if (seedType === 'local') {
      await localMusicService.init();
      const localTracks = localMusicService.getAllTracks().map((r) => toSharedTrack(r));
      if (localTracks.length > 0) {
        const shuffled = [...localTracks].sort(() => Math.random() - 0.5).slice(0, 20);
        set({ activeRadioLabel: `Local Radio: ${seedValue}` });
        await playbackController.playCollection(shuffled, 0);
      }
      return;
    }

    const res = await streamingApiClient.getRadioTracks(seedType, seedValue, 15);
    if (res.tracks.length > 0) {
      set({ activeRadioLabel: `${seedValue} Radio` });
      await playbackController.playCollection(res.tracks, 0);
    }
  },

  exitRadio: () => {
    set({ activeRadioLabel: null });
  },

  hideTrack: async (trackId) => {
    try {
      const prefs = await streamingApiClient.submitDiscoveryFeedback({
        trackId,
        feedbackType: 'hide_track',
      });
      set((state) => ({
        preferences: prefs,
        homeSections: state.homeSections.map((sec) => ({
          ...sec,
          tracks: sec.tracks.filter((t) => t.id !== trackId),
        })),
      }));
    } catch {
      // Local optimistic filter if offline
      set((state) => ({
        homeSections: state.homeSections.map((sec) => ({
          ...sec,
          tracks: sec.tracks.filter((t) => t.id !== trackId),
        })),
      }));
    }
  },

  updatePreferences: async (prefs) => {
    const updated = await streamingApiClient.updateDiscoveryPreferences(prefs);
    set({ preferences: updated });
    await get().loadHomeDiscovery(true);
  },

  resetPreferences: async () => {
    const reset = await streamingApiClient.resetDiscoveryPreferences();
    set({ preferences: reset });
    await get().loadHomeDiscovery(true);
  },
}));
