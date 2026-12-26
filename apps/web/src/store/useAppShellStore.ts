import { create } from 'zustand';
import type { HealthResponse } from '@relax/shared-types';

export type LibraryViewMode = 'grid' | 'list';
export type LibrarySortOrder = 'recent' | 'title' | 'artist';
export type SearchSourceFilter = 'all' | 'local' | 'online';

export interface AppShellStore {
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  backendHealth: HealthResponse | null;
  backendError: string | null;
  updateAvailable: boolean;
  activeProfileId: string;
  searchHistory: string[];
  sourceFilter: SearchSourceFilter;
  libraryViewMode: LibraryViewMode;
  librarySort: LibrarySortOrder;
  likedTrackIds: string[];
  savedAlbumIds: string[];
  followedArtistIds: string[];

  toggleSidebar: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setBackendHealth: (health: HealthResponse | null, error: string | null) => void;
  setUpdateAvailable: (available: boolean) => void;
  setActiveProfileId: (profileId: string) => void;
  addSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;
  setSourceFilter: (filter: SearchSourceFilter) => void;
  setLibraryViewMode: (mode: LibraryViewMode) => void;
  setLibrarySort: (sort: LibrarySortOrder) => void;
  toggleSavedAlbum: (albumId: string) => void;
  toggleFollowedArtist: (artistId: string) => void;
}

const SEARCH_HISTORY_PREFIX = 'relax.searchHistory.v1.';

function loadSearchHistory(profileId: string): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${SEARCH_HISTORY_PREFIX}${profileId}`);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function saveSearchHistory(profileId: string, history: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${SEARCH_HISTORY_PREFIX}${profileId}`, JSON.stringify(history));
  } catch {
    // ignore storage quota errors
  }
}

export const useAppShellStore = create<AppShellStore>((set, get) => ({
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  backendHealth: null,
  backendError: null,
  updateAvailable: false,
  activeProfileId: 'guest',
  searchHistory: loadSearchHistory('guest'),
  sourceFilter: 'all',
  libraryViewMode: 'grid',
  librarySort: 'recent',
  likedTrackIds: [],
  savedAlbumIds: [],
  followedArtistIds: [],

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setBackendHealth: (backendHealth, backendError) => set({ backendHealth, backendError }),
  setUpdateAvailable: (updateAvailable) => set({ updateAvailable }),
  setActiveProfileId: (activeProfileId) =>
    set({
      activeProfileId,
      searchHistory: loadSearchHistory(activeProfileId),
    }),

  addSearchHistory: (query) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    set((state) => {
      const next = [trimmed, ...state.searchHistory.filter((q) => q !== trimmed)].slice(0, 8);
      saveSearchHistory(state.activeProfileId, next);
      return { searchHistory: next };
    });
  },

  clearSearchHistory: () => {
    saveSearchHistory(get().activeProfileId, []);
    set({ searchHistory: [] });
  },
  setSourceFilter: (sourceFilter) => set({ sourceFilter }),
  setLibraryViewMode: (libraryViewMode) => set({ libraryViewMode }),
  setLibrarySort: (librarySort) => set({ librarySort }),

  toggleSavedAlbum: (albumId) =>
    set((state) => ({
      savedAlbumIds: state.savedAlbumIds.includes(albumId)
        ? state.savedAlbumIds.filter((id) => id !== albumId)
        : [...state.savedAlbumIds, albumId],
    })),

  toggleFollowedArtist: (artistId) =>
    set((state) => ({
      followedArtistIds: state.followedArtistIds.includes(artistId)
        ? state.followedArtistIds.filter((id) => id !== artistId)
        : [...state.followedArtistIds, artistId],
    })),
}));
