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

export const useAppShellStore = create<AppShellStore>((set) => ({
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  backendHealth: null,
  backendError: null,
  updateAvailable: false,
  activeProfileId: 'guest',
  searchHistory: [],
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
  setActiveProfileId: (activeProfileId) => set({ activeProfileId }),

  addSearchHistory: (query) => {
    const trimmed = query.trim();
    if (!trimmed) return;
    set((state) => ({
      searchHistory: [trimmed, ...state.searchHistory.filter((q) => q !== trimmed)].slice(0, 8),
    }));
  },

  clearSearchHistory: () => set({ searchHistory: [] }),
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
