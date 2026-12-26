import { create } from 'zustand';
import {
  LocalMusicService,
  toSharedTrack,
  type AudioMetadata,
  type DuplicateGroup,
  type ImportProgress,
  type ImportSummary,
  type LocalFolderRecord,
  type LocalLibraryStats,
  type LocalPlaylistRecord,
  type LocalSearchFilter,
  type LocalTrackRecord,
} from '@relax/local-music';
import { playbackController } from './usePlayerShellStore';

export const localMusicService = new LocalMusicService();
playbackController.resolver.registerAdapter(localMusicService.playbackAdapter);

let scanAbortController: AbortController | null = null;

export interface LocalMusicStore {
  initialized: boolean;
  tracks: LocalTrackRecord[];
  folders: LocalFolderRecord[];
  playlists: LocalPlaylistRecord[];
  duplicates: DuplicateGroup[];
  stats: LocalLibraryStats;
  isScanning: boolean;
  importProgress: ImportProgress | null;
  lastSummary: ImportSummary | null;
  recursiveScan: boolean;

  init: () => Promise<void>;
  importFiles: (files: FileList | File[]) => Promise<ImportSummary>;
  importDirectory: (dirHandle: FileSystemDirectoryHandle) => Promise<ImportSummary>;
  cancelImport: () => void;
  toggleFavorite: (trackId: string) => Promise<void>;
  setDuplicateHidden: (trackId: string, hidden: boolean) => Promise<void>;
  updateMetadata: (trackId: string, overrides: Partial<AudioMetadata>) => Promise<void>;
  restoreMetadata: (trackId: string) => Promise<void>;
  createPlaylist: (title: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  importM3U: (content: string) => Promise<void>;
  exportM3U: (playlistId: string) => string;
  playLocalTrack: (record: LocalTrackRecord) => void;
  playAllLocal: (filter?: LocalSearchFilter) => void;
  setRecursiveScan: (recursive: boolean) => void;
  clearIndex: () => Promise<void>;
}

function snapshotFromService() {
  return {
    tracks: localMusicService.getAllTracks(),
    folders: localMusicService.getFolders(),
    playlists: localMusicService.getPlaylists(),
    duplicates: localMusicService.getDuplicates(),
    stats: localMusicService.getStats(),
  };
}

export const useLocalMusicStore = create<LocalMusicStore>((set, get) => ({
  initialized: false,
  tracks: [],
  folders: [],
  playlists: [],
  duplicates: [],
  stats: {
    totalTracks: 0,
    totalArtists: 0,
    totalAlbums: 0,
    totalDurationMs: 0,
    totalSizeBytes: 0,
    unavailableTracks: 0,
  },
  isScanning: false,
  importProgress: null,
  lastSummary: null,
  recursiveScan: true,

  init: async () => {
    if (get().initialized) return;
    await localMusicService.init();
    set({ initialized: true, ...snapshotFromService() });
  },

  importFiles: async (files) => {
    scanAbortController = new AbortController();
    set({ isScanning: true, importProgress: null, lastSummary: null });
    try {
      const summary = await localMusicService.importFiles(files, {
        recursive: get().recursiveScan,
        signal: scanAbortController.signal,
        onProgress: (p) => set({ importProgress: p }),
      });
      set({ isScanning: false, lastSummary: summary, ...snapshotFromService() });
      return summary;
    } finally {
      scanAbortController = null;
      set({ isScanning: false });
    }
  },

  importDirectory: async (dirHandle) => {
    scanAbortController = new AbortController();
    set({ isScanning: true, importProgress: null, lastSummary: null });
    try {
      const summary = await localMusicService.importDirectoryHandle(dirHandle, {
        recursive: get().recursiveScan,
        signal: scanAbortController.signal,
        onProgress: (p) => set({ importProgress: p }),
      });
      set({ isScanning: false, lastSummary: summary, ...snapshotFromService() });
      return summary;
    } finally {
      scanAbortController = null;
      set({ isScanning: false });
    }
  },

  cancelImport: () => {
    scanAbortController?.abort();
  },

  toggleFavorite: async (trackId) => {
    await localMusicService.toggleFavorite(trackId);
    set(snapshotFromService());
  },

  setDuplicateHidden: async (trackId, hidden) => {
    await localMusicService.setDuplicateHidden(trackId, hidden);
    set(snapshotFromService());
  },

  updateMetadata: async (trackId, overrides) => {
    await localMusicService.updateMetadataOverride(trackId, overrides);
    set(snapshotFromService());
  },

  restoreMetadata: async (trackId) => {
    await localMusicService.restoreOriginalMetadata(trackId);
    set(snapshotFromService());
  },

  createPlaylist: async (title) => {
    await localMusicService.createPlaylist(title);
    set(snapshotFromService());
  },

  deletePlaylist: async (playlistId) => {
    await localMusicService.deletePlaylist(playlistId);
    set(snapshotFromService());
  },

  addTrackToPlaylist: async (playlistId, trackId) => {
    await localMusicService.addTrackToPlaylist(playlistId, trackId);
    set(snapshotFromService());
  },

  importM3U: async (content) => {
    await localMusicService.importPlaylistM3U(content);
    set(snapshotFromService());
  },

  exportM3U: (playlistId) => localMusicService.exportPlaylistM3U(playlistId),

  playLocalTrack: (record) => {
    void playbackController.playTrack(toSharedTrack(record));
  },

  playAllLocal: (filter) => {
    const shared = localMusicService.getSharedTracks(filter);
    if (shared.length > 0) {
      void playbackController.playCollection(shared, 0);
    }
  },

  setRecursiveScan: (recursiveScan) => set({ recursiveScan }),

  clearIndex: async () => {
    await localMusicService.clearIndex();
    set({ lastSummary: null, importProgress: null, ...snapshotFromService() });
  },
}));
