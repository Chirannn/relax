import type { Track } from '@relax/shared-types';

export type SupportedAudioFormat =
  | 'mp3'
  | 'flac'
  | 'wav'
  | 'aac'
  | 'm4a'
  | 'ogg'
  | 'opus'
  | 'aiff'
  | 'wma'
  | 'alac';

export interface AudioMetadata {
  title: string;
  artist?: string;
  albumArtist?: string;
  album?: string;
  genre?: string;
  year?: number;
  trackNumber?: number;
  discNumber?: number;
  composer?: string;
  durationMs: number;
  bitrate?: number;
  sampleRate?: number;
  bitDepth?: number;
  codec?: string;
  channels?: number;
  lyrics?: string;
}

export interface LocalTrackRecord {
  id: string;
  fileName: string;
  filePath: string;
  folderId?: string;
  folderName?: string;
  fileSize: number;
  lastModified: number;
  fingerprint: string;
  format: SupportedAudioFormat;
  metadata: AudioMetadata;
  overrides?: Partial<AudioMetadata>;
  artworkDataUrl?: string;
  importedAt: number;
  lastScannedAt: number;
  isAvailable: boolean;
  isFavorite: boolean;
  hiddenAsDuplicate: boolean;
  playCount: number;
  lastPlayedAt?: number;
}

export interface LocalFolderRecord {
  id: string;
  name: string;
  path: string;
  recursive: boolean;
  autoScan: boolean;
  exclusions: string[];
  lastScannedAt: number;
  trackCount: number;
}

export interface LocalPlaylistRecord {
  id: string;
  title: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface DuplicateGroup {
  groupId: string;
  reason: 'identical_file' | 'metadata_similarity';
  tracks: LocalTrackRecord[];
}

export interface ImportProgress {
  total: number;
  processed: number;
  imported: number;
  skipped: number;
  failed: number;
  currentFile?: string;
  cancelled: boolean;
}

export interface ImportFailure {
  fileName: string;
  reason: string;
}

export interface ImportSummary {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  cancelled: boolean;
  failures: ImportFailure[];
}

export interface LocalLibraryStats {
  totalTracks: number;
  totalArtists: number;
  totalAlbums: number;
  totalDurationMs: number;
  totalSizeBytes: number;
  unavailableTracks: number;
}

export function toSharedTrack(record: LocalTrackRecord, resolvedUri = ''): Track {
  const effective = { ...record.metadata, ...record.overrides };
  const artistName = effective.artist ?? 'Unknown Artist';
  return {
    id: record.id,
    title: effective.title || record.fileName,
    artists: [{ id: `local-artist-${artistName.toLowerCase()}`, name: artistName }],
    album: effective.album
      ? {
          id: `local-album-${effective.album.toLowerCase()}`,
          title: effective.album,
          artworkUrl: record.artworkDataUrl,
          releaseDate: effective.year ? String(effective.year) : undefined,
        }
      : undefined,
    durationMs: effective.durationMs,
    genre: effective.genre,
    sourceType: 'local',
    providerId: 'local-device',
    providerTrackId: record.id,
    audioFormat: record.format,
    sourceUri: resolvedUri,
    artworkUrl: record.artworkDataUrl,
    isPlayable: record.isAvailable,
    availabilityReason: record.isAvailable ? undefined : 'Local file unavailable or moved.',
    capabilities: {
      canSeek: true,
      canPause: true,
      canSkip: true,
      supportsGapless: false,
    },
  };
}
