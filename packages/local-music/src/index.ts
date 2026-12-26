export { LocalMusicService, LocalPlaybackAdapter } from './LocalMusicService';
export {
  checkBrowserPlaybackSupport,
  detectAudioFormat,
  detectFormatByMagicBytes,
  type FormatDetectionResult,
} from './formats/AudioFormatDetector';
export { extractAudioMetadata, type ExtractedMetadataResult } from './metadata/MetadataExtractor';
export {
  createDefaultLocalDatabase,
  IndexedDbLocalMusicDatabase,
  InMemoryLocalMusicDatabase,
  type LocalMusicDatabase,
} from './storage/LocalMusicDatabase';
export { scanDirectoryHandle, scanFileList, type ScanOptions, type ScannedFileEntry } from './scanner/FolderScanner';
export { detectDuplicates } from './duplicates/DuplicateDetector';
export {
  searchAndFilterLocalTracks,
  type LocalSearchFilter,
  type LocalSortField,
} from './search/LocalSearchEngine';
export { exportPlaylistToM3U, parseM3U } from './playlists/M3uPlaylistCodec';
export {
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
  type SupportedAudioFormat,
} from './types';
