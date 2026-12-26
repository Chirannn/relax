import type { AudioSourceAdapter, ResolvedAudioSource } from '@relax/player-core';
import type { Track, TrackSourceType } from '@relax/shared-types';
import { detectAudioFormat } from './formats/AudioFormatDetector';
import { detectDuplicates } from './duplicates/DuplicateDetector';
import { extractAudioMetadata } from './metadata/MetadataExtractor';
import { exportPlaylistToM3U, parseM3U } from './playlists/M3uPlaylistCodec';
import { scanDirectoryHandle, scanFileList, type ScannedFileEntry } from './scanner/FolderScanner';
import { searchAndFilterLocalTracks, type LocalSearchFilter } from './search/LocalSearchEngine';
import { createDefaultLocalDatabase, type LocalMusicDatabase } from './storage/LocalMusicDatabase';
import {
  toSharedTrack,
  type AudioMetadata,
  type DuplicateGroup,
  type ImportFailure,
  type ImportProgress,
  type ImportSummary,
  type LocalFolderRecord,
  type LocalLibraryStats,
  type LocalPlaylistRecord,
  type LocalTrackRecord,
} from './types';

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file.'));
    reader.readAsArrayBuffer(file);
  });
}

function buildFingerprint(fileName: string, fileSize: number, lastModified: number): string {
  return `${fileSize}-${lastModified}-${fileName.toLowerCase()}`;
}

function buildTrackId(filePath: string, fileSize: number): string {
  let hash = 2166136261;
  const input = `${filePath}:${fileSize}`;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `local-${(hash >>> 0).toString(16)}`;
}

export class LocalPlaybackAdapter implements AudioSourceAdapter {
  readonly supportedTypes: readonly TrackSourceType[] = ['local'];
  private readonly fileRegistry = new Map<string, File>();
  private readonly activeUrls = new Map<string, string>();

  registerFile(trackId: string, file: File): void {
    this.fileRegistry.set(trackId, file);
  }

  hasFile(trackId: string): boolean {
    return this.fileRegistry.has(trackId);
  }

  canResolve(track: Track): boolean {
    return track.sourceType === 'local' && track.isPlayable && (this.fileRegistry.has(track.id) || Boolean(track.sourceUri));
  }

  async resolve(track: Track): Promise<ResolvedAudioSource> {
    if (!track.isPlayable) {
      throw new Error(track.availabilityReason ?? `Local track "${track.title}" is unavailable.`);
    }
    const file = this.fileRegistry.get(track.id);
    if (file && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const existing = this.activeUrls.get(track.id);
      if (existing) {
        return { track, resolvedUri: existing, sourceType: 'local' };
      }
      const objectUrl = URL.createObjectURL(file);
      this.activeUrls.set(track.id, objectUrl);
      return { track, resolvedUri: objectUrl, sourceType: 'local' };
    }
    if (track.sourceUri) {
      return { track, resolvedUri: track.sourceUri, sourceType: 'local' };
    }
    throw new Error(`Local file handle for "${track.title}" is not loaded in this session.`);
  }

  dispose(): void {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      for (const url of this.activeUrls.values()) {
        URL.revokeObjectURL(url);
      }
    }
    this.activeUrls.clear();
    this.fileRegistry.clear();
  }
}

export class LocalMusicService {
  private tracks = new Map<string, LocalTrackRecord>();
  private folders = new Map<string, LocalFolderRecord>();
  private playlists = new Map<string, LocalPlaylistRecord>();
  public readonly playbackAdapter = new LocalPlaybackAdapter();

  constructor(private readonly db: LocalMusicDatabase = createDefaultLocalDatabase()) {}

  async init(): Promise<void> {
    const [tracks, folders, playlists] = await Promise.all([
      this.db.getAllTracks(),
      this.db.getAllFolders(),
      this.db.getAllPlaylists(),
    ]);
    this.tracks.clear();
    for (const t of tracks) {
      // Mark tracks without an in-memory file handle as needing re-authorization if no persistent URI exists
      const available = this.playbackAdapter.hasFile(t.id) ? t.isAvailable : t.isAvailable;
      this.tracks.set(t.id, { ...t, isAvailable: available });
    }
    this.folders = new Map(folders.map((f) => [f.id, f]));
    this.playlists = new Map(playlists.map((p) => [p.id, p]));
  }

  async importFiles(
    files: FileList | File[],
    options?: {
      folderName?: string;
      folderId?: string;
      recursive?: boolean;
      exclusions?: string[];
      signal?: AbortSignal;
      onProgress?: (progress: ImportProgress) => void;
    }
  ): Promise<ImportSummary> {
    const entries = scanFileList(files, {
      recursive: options?.recursive ?? true,
      exclusions: options?.exclusions,
      signal: options?.signal,
    });
    return this.processScannedEntries(entries, options);
  }

  async importDirectoryHandle(
    dirHandle: FileSystemDirectoryHandle,
    options?: {
      recursive?: boolean;
      exclusions?: string[];
      signal?: AbortSignal;
      onProgress?: (progress: ImportProgress) => void;
    }
  ): Promise<ImportSummary> {
    const entries = await scanDirectoryHandle(dirHandle, {
      recursive: options?.recursive ?? true,
      exclusions: options?.exclusions,
      signal: options?.signal,
    });
    const folderId = `folder-${dirHandle.name.toLowerCase()}-${Date.now()}`;
    const folder: LocalFolderRecord = {
      id: folderId,
      name: dirHandle.name,
      path: dirHandle.name,
      recursive: options?.recursive ?? true,
      autoScan: false,
      exclusions: options?.exclusions ?? [],
      lastScannedAt: Date.now(),
      trackCount: entries.length,
    };
    this.folders.set(folder.id, folder);
    await this.db.putFolder(folder);

    return this.processScannedEntries(entries, {
      ...options,
      folderId: folder.id,
      folderName: folder.name,
    });
  }

  private async processScannedEntries(
    entries: ScannedFileEntry[],
    options?: {
      folderId?: string;
      folderName?: string;
      signal?: AbortSignal;
      onProgress?: (progress: ImportProgress) => void;
    }
  ): Promise<ImportSummary> {
    const failures: ImportFailure[] = [];
    let imported = 0;
    let skipped = 0;
    let processed = 0;
    const batch: LocalTrackRecord[] = [];
    const now = Date.now();

    for (const entry of entries) {
      if (options?.signal?.aborted) {
        break;
      }

      processed += 1;
      options?.onProgress?.({
        total: entries.length,
        processed,
        imported,
        skipped,
        failed: failures.length,
        currentFile: entry.file.name,
        cancelled: false,
      });

      try {
        const buffer = await readFileAsArrayBuffer(entry.file);
        const header = new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength));
        const formatInfo = detectAudioFormat(entry.file.name, header);

        if (!formatInfo.supported || !formatInfo.format) {
          failures.push({
            fileName: entry.file.name,
            reason: formatInfo.reason ?? 'Unsupported audio format.',
          });
          continue;
        }

        const id = buildTrackId(entry.relativePath, entry.file.size);
        const fingerprint = buildFingerprint(entry.file.name, entry.file.size, entry.file.lastModified);
        const existing = this.tracks.get(id);

        this.playbackAdapter.registerFile(id, entry.file);

        if (existing && existing.fingerprint === fingerprint) {
          const updated: LocalTrackRecord = {
            ...existing,
            isAvailable: formatInfo.playableInBrowser,
            lastScannedAt: now,
          };
          this.tracks.set(id, updated);
          batch.push(updated);
          skipped += 1;
          continue;
        }

        const extracted = await extractAudioMetadata(entry.file.name, buffer, formatInfo.format);
        const record: LocalTrackRecord = {
          id,
          fileName: entry.file.name,
          filePath: entry.relativePath,
          folderId: options?.folderId,
          folderName: options?.folderName ?? entry.relativePath.split('/')[0],
          fileSize: entry.file.size,
          lastModified: entry.file.lastModified,
          fingerprint,
          format: formatInfo.format,
          metadata: extracted.metadata,
          artworkDataUrl: extracted.artworkDataUrl,
          importedAt: now,
          lastScannedAt: now,
          isAvailable: formatInfo.playableInBrowser,
          isFavorite: existing?.isFavorite ?? false,
          hiddenAsDuplicate: existing?.hiddenAsDuplicate ?? false,
          playCount: existing?.playCount ?? 0,
          lastPlayedAt: existing?.lastPlayedAt,
        };

        this.tracks.set(id, record);
        batch.push(record);
        imported += 1;
      } catch (err) {
        failures.push({
          fileName: entry.file.name,
          reason: err instanceof Error ? err.message : 'Failed to read audio file.',
        });
      }
    }

    if (batch.length > 0) {
      await this.db.putTracks(batch);
    }

    return {
      total: entries.length,
      imported,
      skipped,
      failed: failures.length,
      cancelled: Boolean(options?.signal?.aborted),
      failures,
    };
  }

  getAllTracks(): LocalTrackRecord[] {
    return [...this.tracks.values()];
  }

  getSharedTracks(filter?: LocalSearchFilter): Track[] {
    return this.searchTracks(filter).map((r) => toSharedTrack(r));
  }

  searchTracks(filter?: LocalSearchFilter): LocalTrackRecord[] {
    return searchAndFilterLocalTracks(this.getAllTracks(), filter);
  }

  getDuplicates(): DuplicateGroup[] {
    return detectDuplicates(this.getAllTracks());
  }

  async setDuplicateHidden(trackId: string, hidden: boolean): Promise<void> {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const updated = { ...track, hiddenAsDuplicate: hidden };
    this.tracks.set(trackId, updated);
    await this.db.putTracks([updated]);
  }

  async toggleFavorite(trackId: string): Promise<boolean> {
    const track = this.tracks.get(trackId);
    if (!track) return false;
    const updated = { ...track, isFavorite: !track.isFavorite };
    this.tracks.set(trackId, updated);
    await this.db.putTracks([updated]);
    return updated.isFavorite;
  }

  async updateMetadataOverride(trackId: string, overrides: Partial<AudioMetadata>): Promise<void> {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const updated: LocalTrackRecord = {
      ...track,
      overrides: { ...track.overrides, ...overrides },
    };
    this.tracks.set(trackId, updated);
    await this.db.putTracks([updated]);
  }

  async restoreOriginalMetadata(trackId: string): Promise<void> {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const updated: LocalTrackRecord = { ...track, overrides: undefined };
    this.tracks.set(trackId, updated);
    await this.db.putTracks([updated]);
  }

  async markUnavailable(trackId: string): Promise<void> {
    const track = this.tracks.get(trackId);
    if (!track) return;
    const updated: LocalTrackRecord = { ...track, isAvailable: false };
    this.tracks.set(trackId, updated);
    await this.db.putTracks([updated]);
  }

  getStats(): LocalLibraryStats {
    const artists = new Set<string>();
    const albums = new Set<string>();
    let totalDurationMs = 0;
    let totalSizeBytes = 0;
    let unavailableTracks = 0;

    for (const t of this.tracks.values()) {
      const eff = { ...t.metadata, ...t.overrides };
      if (eff.artist) artists.add(eff.artist.toLowerCase());
      if (eff.album) albums.add(eff.album.toLowerCase());
      totalDurationMs += eff.durationMs;
      totalSizeBytes += t.fileSize;
      if (!t.isAvailable) unavailableTracks += 1;
    }

    return {
      totalTracks: this.tracks.size,
      totalArtists: artists.size,
      totalAlbums: albums.size,
      totalDurationMs,
      totalSizeBytes,
      unavailableTracks,
    };
  }

  getFolders(): LocalFolderRecord[] {
    return [...this.folders.values()];
  }

  async removeFolder(folderId: string): Promise<void> {
    this.folders.delete(folderId);
    await this.db.deleteFolder(folderId);
  }

  getPlaylists(): LocalPlaylistRecord[] {
    return [...this.playlists.values()];
  }

  async createPlaylist(title: string, description?: string): Promise<LocalPlaylistRecord> {
    const now = Date.now();
    const playlist: LocalPlaylistRecord = {
      id: `local-pl-${now}-${this.playlists.size + 1}`,
      title: title.trim() || 'Untitled Playlist',
      description,
      trackIds: [],
      createdAt: now,
      updatedAt: now,
    };
    this.playlists.set(playlist.id, playlist);
    await this.db.putPlaylist(playlist);
    return playlist;
  }

  async renamePlaylist(playlistId: string, title: string): Promise<void> {
    const pl = this.playlists.get(playlistId);
    if (!pl) return;
    const updated = { ...pl, title: title.trim() || pl.title, updatedAt: Date.now() };
    this.playlists.set(playlistId, updated);
    await this.db.putPlaylist(updated);
  }

  async deletePlaylist(playlistId: string): Promise<void> {
    this.playlists.delete(playlistId);
    await this.db.deletePlaylist(playlistId);
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<void> {
    const pl = this.playlists.get(playlistId);
    if (!pl) return;
    const updated = {
      ...pl,
      trackIds: [...pl.trackIds, trackId],
      updatedAt: Date.now(),
    };
    this.playlists.set(playlistId, updated);
    await this.db.putPlaylist(updated);
  }

  async removeTrackFromPlaylist(playlistId: string, index: number): Promise<void> {
    const pl = this.playlists.get(playlistId);
    if (!pl || index < 0 || index >= pl.trackIds.length) return;
    const nextIds = [...pl.trackIds];
    nextIds.splice(index, 1);
    const updated = { ...pl, trackIds: nextIds, updatedAt: Date.now() };
    this.playlists.set(playlistId, updated);
    await this.db.putPlaylist(updated);
  }

  exportPlaylistM3U(playlistId: string): string {
    const pl = this.playlists.get(playlistId);
    if (!pl) return '';
    return exportPlaylistToM3U(pl, this.tracks);
  }

  async importPlaylistM3U(content: string, fallbackTitle = 'Imported Playlist'): Promise<LocalPlaylistRecord> {
    const parsed = parseM3U(content);
    const pl = await this.createPlaylist(parsed.title ?? fallbackTitle);
    const allTracks = this.getAllTracks();
    const matchedIds: string[] = [];

    for (const p of parsed.paths) {
      const normalized = p.replace(/\\/g, '/').toLowerCase();
      const match = allTracks.find(
        (t) =>
          t.filePath.replace(/\\/g, '/').toLowerCase() === normalized ||
          t.fileName.toLowerCase() === normalized.split('/').pop()
      );
      if (match) matchedIds.push(match.id);
    }

    const updated = { ...pl, trackIds: matchedIds, updatedAt: Date.now() };
    this.playlists.set(pl.id, updated);
    await this.db.putPlaylist(updated);
    return updated;
  }

  async clearIndex(): Promise<void> {
    this.tracks.clear();
    this.playbackAdapter.dispose();
    await this.db.clearTracks();
  }
}
