import type { LocalFolderRecord, LocalPlaylistRecord, LocalTrackRecord } from '../types';

export interface LocalMusicDatabase {
  getAllTracks(): Promise<LocalTrackRecord[]>;
  putTracks(tracks: LocalTrackRecord[]): Promise<void>;
  deleteTrack(id: string): Promise<void>;
  clearTracks(): Promise<void>;

  getAllFolders(): Promise<LocalFolderRecord[]>;
  putFolder(folder: LocalFolderRecord): Promise<void>;
  deleteFolder(id: string): Promise<void>;

  getAllPlaylists(): Promise<LocalPlaylistRecord[]>;
  putPlaylist(playlist: LocalPlaylistRecord): Promise<void>;
  deletePlaylist(id: string): Promise<void>;
}

export class InMemoryLocalMusicDatabase implements LocalMusicDatabase {
  private tracks = new Map<string, LocalTrackRecord>();
  private folders = new Map<string, LocalFolderRecord>();
  private playlists = new Map<string, LocalPlaylistRecord>();

  async getAllTracks(): Promise<LocalTrackRecord[]> {
    return [...this.tracks.values()];
  }

  async putTracks(tracks: LocalTrackRecord[]): Promise<void> {
    for (const track of tracks) {
      this.tracks.set(track.id, track);
    }
  }

  async deleteTrack(id: string): Promise<void> {
    this.tracks.delete(id);
  }

  async clearTracks(): Promise<void> {
    this.tracks.clear();
  }

  async getAllFolders(): Promise<LocalFolderRecord[]> {
    return [...this.folders.values()];
  }

  async putFolder(folder: LocalFolderRecord): Promise<void> {
    this.folders.set(folder.id, folder);
  }

  async deleteFolder(id: string): Promise<void> {
    this.folders.delete(id);
  }

  async getAllPlaylists(): Promise<LocalPlaylistRecord[]> {
    return [...this.playlists.values()];
  }

  async putPlaylist(playlist: LocalPlaylistRecord): Promise<void> {
    this.playlists.set(playlist.id, playlist);
  }

  async deletePlaylist(id: string): Promise<void> {
    this.playlists.delete(id);
  }
}

const DB_NAME = 'relax_local_music_v1';
const DB_VERSION = 1;

export class IndexedDbLocalMusicDatabase implements LocalMusicDatabase {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('tracks')) {
          db.createObjectStore('tracks', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('folders')) {
          db.createObjectStore('folders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('playlists')) {
          db.createObjectStore('playlists', { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return this.dbPromise;
  }

  private async getAllFromStore<T>(storeName: string): Promise<T[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  }

  private async putItems<T>(storeName: string, items: T[]): Promise<void> {
    if (items.length === 0) return;
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  private async deleteItem(storeName: string, id: string): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  getAllTracks(): Promise<LocalTrackRecord[]> {
    return this.getAllFromStore<LocalTrackRecord>('tracks');
  }

  putTracks(tracks: LocalTrackRecord[]): Promise<void> {
    return this.putItems('tracks', tracks);
  }

  deleteTrack(id: string): Promise<void> {
    return this.deleteItem('tracks', id);
  }

  async clearTracks(): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tracks', 'readwrite');
      tx.objectStore('tracks').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  getAllFolders(): Promise<LocalFolderRecord[]> {
    return this.getAllFromStore<LocalFolderRecord>('folders');
  }

  putFolder(folder: LocalFolderRecord): Promise<void> {
    return this.putItems('folders', [folder]);
  }

  deleteFolder(id: string): Promise<void> {
    return this.deleteItem('folders', id);
  }

  getAllPlaylists(): Promise<LocalPlaylistRecord[]> {
    return this.getAllFromStore<LocalPlaylistRecord>('playlists');
  }

  putPlaylist(playlist: LocalPlaylistRecord): Promise<void> {
    return this.putItems('playlists', [playlist]);
  }

  deletePlaylist(id: string): Promise<void> {
    return this.deleteItem('playlists', id);
  }
}

export function createDefaultLocalDatabase(): LocalMusicDatabase {
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDbLocalMusicDatabase();
  }
  return new InMemoryLocalMusicDatabase();
}
