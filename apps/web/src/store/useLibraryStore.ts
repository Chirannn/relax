import { create } from 'zustand';
import type {
  AlbumSummary,
  ArtistSummary,
  LibraryCollection,
  LibraryEventType,
  PlaylistEntry,
  Track,
  UnifiedPlaylist,
} from '@relax/shared-types';

const STORAGE_KEY = 'relax.library.v1';

type LibraryListener = (event: LibraryEventType) => void;
const listeners = new Set<LibraryListener>();

function emitLibraryEvent(event: LibraryEventType): void {
  for (const listener of listeners) {
    listener(event);
  }
}

export function subscribeLibraryEvents(listener: LibraryListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

interface PersistedLibrary {
  likedTracks: Track[];
  savedAlbums: AlbumSummary[];
  followedArtists: ArtistSummary[];
  playlists: UnifiedPlaylist[];
  collections: LibraryCollection[];
}

function loadSnapshot(): PersistedLibrary {
  if (typeof window === 'undefined') {
    return { likedTracks: [], savedAlbums: [], followedArtists: [], playlists: [], collections: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { likedTracks: [], savedAlbums: [], followedArtists: [], playlists: [], collections: [] };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedLibrary>;
    return {
      likedTracks: Array.isArray(parsed.likedTracks) ? parsed.likedTracks : [],
      savedAlbums: Array.isArray(parsed.savedAlbums) ? parsed.savedAlbums : [],
      followedArtists: Array.isArray(parsed.followedArtists) ? parsed.followedArtists : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
    };
  } catch {
    return { likedTracks: [], savedAlbums: [], followedArtists: [], playlists: [], collections: [] };
  }
}

function saveSnapshot(data: PersistedLibrary): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

let entrySeq = 0;
function createEntry(track: Track, position: number): PlaylistEntry {
  entrySeq += 1;
  return {
    entryId: `pe-${Date.now()}-${entrySeq}`,
    track,
    position,
    addedAt: Date.now(),
  };
}

export interface LibraryStore extends PersistedLibrary {
  isTrackLiked: (trackId: string) => boolean;
  toggleLikeTrack: (track: Track) => boolean;

  isAlbumSaved: (albumId: string) => boolean;
  toggleSaveAlbum: (album: AlbumSummary) => boolean;

  isArtistFollowed: (artistId: string) => boolean;
  toggleFollowArtist: (artist: ArtistSummary) => boolean;

  createPlaylist: (title: string, description?: string) => UnifiedPlaylist;
  updatePlaylistMeta: (
    playlistId: string,
    patch: { title?: string; description?: string; artworkUrl?: string }
  ) => void;
  duplicatePlaylist: (playlistId: string) => UnifiedPlaylist | null;
  deletePlaylist: (playlistId: string) => void;
  clearPlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => void;
  removeEntryFromPlaylist: (playlistId: string, entryId: string) => void;
  reorderPlaylist: (playlistId: string, fromIndex: number, toIndex: number) => void;
  mergePlaylists: (sourceId: string, targetId: string) => void;
  importPlaylistData: (title: string, tracks: Track[]) => UnifiedPlaylist;

  createCollection: (name: string, description?: string) => LibraryCollection;
  deleteCollection: (collectionId: string) => void;
  togglePinCollection: (collectionId: string) => void;
  assignPlaylistToCollection: (collectionId: string, playlistId: string) => void;
}

const initial = loadSnapshot();

function persistFromState(state: LibraryStore): void {
  saveSnapshot({
    likedTracks: state.likedTracks,
    savedAlbums: state.savedAlbums,
    followedArtists: state.followedArtists,
    playlists: state.playlists,
    collections: state.collections,
  });
}

export const useLibraryStore = create<LibraryStore>((set, get) => ({
  ...initial,

  isTrackLiked: (trackId) => get().likedTracks.some((t) => t.id === trackId),

  toggleLikeTrack: (track) => {
    const exists = get().likedTracks.some((t) => t.id === track.id);
    set((state) => ({
      likedTracks: exists
        ? state.likedTracks.filter((t) => t.id !== track.id)
        : [track, ...state.likedTracks],
    }));
    persistFromState(get());
    emitLibraryEvent(exists ? 'TRACK_UNLIKED' : 'TRACK_LIKED');
    void import('./useRecommendationStore').then((m) => {
      const rec = m.useRecommendationStore.getState();
      if (!exists) {
        rec.recordEvent({
          eventId: `ev-like-${track.id}-${Date.now()}`,
          trackId: track.id,
          artistNames: track.artists.map((a) => a.name),
          genres: track.genre ? [track.genre] : [],
          sourceType: track.sourceType,
          eventType: 'TRACK_LIKED',
          listenedMs: track.durationMs || 180000,
          durationMs: track.durationMs || 180000,
          timestamp: Date.now(),
        });
      }
      rec.refreshRecommendations();
    });
    return !exists;
  },

  isAlbumSaved: (albumId) => get().savedAlbums.some((a) => a.id === albumId),

  toggleSaveAlbum: (album) => {
    const exists = get().savedAlbums.some((a) => a.id === album.id);
    set((state) => ({
      savedAlbums: exists
        ? state.savedAlbums.filter((a) => a.id !== album.id)
        : [album, ...state.savedAlbums],
    }));
    persistFromState(get());
    emitLibraryEvent(exists ? 'ALBUM_REMOVED' : 'ALBUM_SAVED');
    return !exists;
  },

  isArtistFollowed: (artistId) => get().followedArtists.some((a) => a.id === artistId),

  toggleFollowArtist: (artist) => {
    const exists = get().followedArtists.some((a) => a.id === artist.id);
    set((state) => ({
      followedArtists: exists
        ? state.followedArtists.filter((a) => a.id !== artist.id)
        : [artist, ...state.followedArtists],
    }));
    persistFromState(get());
    emitLibraryEvent(exists ? 'ARTIST_UNFOLLOWED' : 'ARTIST_FOLLOWED');
    return !exists;
  },

  createPlaylist: (title, description) => {
    const now = Date.now();
    const playlist: UnifiedPlaylist = {
      id: `pl-${now}-${get().playlists.length + 1}`,
      title: title.trim() || 'Untitled Playlist',
      description: description?.trim() || undefined,
      ownerName: 'You',
      visibility: 'private',
      revision: 1,
      isCollaborative: false,
      entries: [],
      createdAt: now,
      updatedAt: now,
    };
    set((state) => ({ playlists: [playlist, ...state.playlists] }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_CREATED');
    return playlist;
  },

  updatePlaylistMeta: (playlistId, patch) => {
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId
          ? {
              ...pl,
              title: patch.title !== undefined ? patch.title.trim() || pl.title : pl.title,
              description: patch.description !== undefined ? patch.description : pl.description,
              artworkUrl: patch.artworkUrl !== undefined ? patch.artworkUrl : pl.artworkUrl,
              revision: pl.revision + 1,
              updatedAt: Date.now(),
            }
          : pl
      ),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_UPDATED');
  },

  duplicatePlaylist: (playlistId) => {
    const source = get().playlists.find((p) => p.id === playlistId);
    if (!source) return null;
    const now = Date.now();
    const copy: UnifiedPlaylist = {
      ...source,
      id: `pl-${now}-${get().playlists.length + 1}`,
      title: `${source.title} (Copy)`,
      revision: 1,
      shareToken: undefined,
      entries: source.entries.map((e, idx) => createEntry(e.track, idx)),
      createdAt: now,
      updatedAt: now,
    };
    set((state) => ({ playlists: [copy, ...state.playlists] }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_CREATED');
    return copy;
  },

  deletePlaylist: (playlistId) => {
    set((state) => ({
      playlists: state.playlists.filter((p) => p.id !== playlistId),
      collections: state.collections.map((c) => ({
        ...c,
        playlistIds: c.playlistIds.filter((id) => id !== playlistId),
      })),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_DELETED');
  },

  clearPlaylist: (playlistId) => {
    set((state) => ({
      playlists: state.playlists.map((pl) =>
        pl.id === playlistId
          ? { ...pl, entries: [], revision: pl.revision + 1, updatedAt: Date.now() }
          : pl
      ),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_UPDATED');
  },

  addTrackToPlaylist: (playlistId, track) => {
    set((state) => ({
      playlists: state.playlists.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const nextEntry = createEntry(track, pl.entries.length);
        return {
          ...pl,
          entries: [...pl.entries, nextEntry],
          revision: pl.revision + 1,
          updatedAt: Date.now(),
        };
      }),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_TRACK_ADDED');
  },

  removeEntryFromPlaylist: (playlistId, entryId) => {
    set((state) => ({
      playlists: state.playlists.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const remaining = pl.entries
          .filter((e) => e.entryId !== entryId)
          .map((e, idx) => ({ ...e, position: idx }));
        return {
          ...pl,
          entries: remaining,
          revision: pl.revision + 1,
          updatedAt: Date.now(),
        };
      }),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_TRACK_REMOVED');
  },

  reorderPlaylist: (playlistId, fromIndex, toIndex) => {
    set((state) => ({
      playlists: state.playlists.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= pl.entries.length ||
          toIndex >= pl.entries.length
        ) {
          return pl;
        }
        const next = [...pl.entries];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return {
          ...pl,
          entries: next.map((e, idx) => ({ ...e, position: idx })),
          revision: pl.revision + 1,
          updatedAt: Date.now(),
        };
      }),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_REORDERED');
  },

  mergePlaylists: (sourceId, targetId) => {
    if (sourceId === targetId) return;
    const source = get().playlists.find((p) => p.id === sourceId);
    if (!source) return;
    set((state) => ({
      playlists: state.playlists.map((pl) => {
        if (pl.id !== targetId) return pl;
        const baseLen = pl.entries.length;
        const appended = source.entries.map((e, idx) => createEntry(e.track, baseLen + idx));
        return {
          ...pl,
          entries: [...pl.entries, ...appended],
          revision: pl.revision + 1,
          updatedAt: Date.now(),
        };
      }),
    }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_UPDATED');
  },

  importPlaylistData: (title, tracks) => {
    const now = Date.now();
    const playlist: UnifiedPlaylist = {
      id: `pl-${now}-${get().playlists.length + 1}`,
      title: title.trim() || 'Imported Playlist',
      ownerName: 'You',
      visibility: 'private',
      revision: 1,
      isCollaborative: false,
      entries: tracks.map((t, idx) => createEntry(t, idx)),
      createdAt: now,
      updatedAt: now,
    };
    set((state) => ({ playlists: [playlist, ...state.playlists] }));
    persistFromState(get());
    emitLibraryEvent('PLAYLIST_CREATED');
    return playlist;
  },

  createCollection: (name, description) => {
    const col: LibraryCollection = {
      id: `col-${Date.now()}-${get().collections.length + 1}`,
      name: name.trim() || 'New Collection',
      description,
      playlistIds: [],
      pinned: false,
      createdAt: Date.now(),
    };
    set((state) => ({ collections: [col, ...state.collections] }));
    persistFromState(get());
    emitLibraryEvent('COLLECTION_UPDATED');
    return col;
  },

  deleteCollection: (collectionId) => {
    set((state) => ({
      collections: state.collections.filter((c) => c.id !== collectionId),
    }));
    persistFromState(get());
    emitLibraryEvent('COLLECTION_UPDATED');
  },

  togglePinCollection: (collectionId) => {
    set((state) => ({
      collections: state.collections.map((c) =>
        c.id === collectionId ? { ...c, pinned: !c.pinned } : c
      ),
    }));
    persistFromState(get());
    emitLibraryEvent('COLLECTION_UPDATED');
  },

  assignPlaylistToCollection: (collectionId, playlistId) => {
    set((state) => ({
      collections: state.collections.map((c) =>
        c.id === collectionId && !c.playlistIds.includes(playlistId)
          ? { ...c, playlistIds: [...c.playlistIds, playlistId] }
          : c
      ),
    }));
    persistFromState(get());
    emitLibraryEvent('COLLECTION_UPDATED');
  },
}));
