export type TrackSourceType =
  | 'local'
  | 'stream'
  | 'offline_licensed'
  | 'podcast'
  | 'audiobook';

export interface ArtistSummary {
  id: string;
  name: string;
  imageUrl?: string;
}

export interface AlbumSummary {
  id: string;
  title: string;
  artworkUrl?: string;
  releaseDate?: string;
}

export interface PlaybackCapabilities {
  canSeek: boolean;
  canPause: boolean;
  canSkip: boolean;
  supportsGapless?: boolean;
}

export type StreamingQuality =
  | 'auto'
  | 'data_saver'
  | 'low'
  | 'normal'
  | 'high'
  | 'very_high'
  | 'lossless';

export type ProviderHealthStatus =
  | 'connected'
  | 'disconnected'
  | 'authentication_required'
  | 'rate_limited'
  | 'temporarily_unavailable'
  | 'configuration_required'
  | 'restricted';

export interface ProviderCapabilitiesInfo {
  supportsStreaming: boolean;
  supportsSearch: boolean;
  supportsArtistDetails: boolean;
  supportsAlbumDetails: boolean;
  supportsPlaylistDetails: boolean;
  supportsOfflineDownload: boolean;
  requiresAuth: boolean;
  supportedQualities: StreamingQuality[];
}

export interface ProviderSummary {
  id: string;
  name: string;
  providerType: 'open_catalog' | 'licensed_oauth' | 'metadata_only';
  enabled: boolean;
  status: ProviderHealthStatus;
  capabilities: ProviderCapabilitiesInfo;
  latencyMs?: number;
  limitations?: string;
}

export interface Track {
  id: string;
  title: string;
  artists: ArtistSummary[];
  album?: AlbumSummary;
  durationMs: number;
  genre?: string;
  releaseDate?: string;
  isrc?: string;
  explicit?: boolean;
  sourceType: TrackSourceType;
  providerId: string;
  providerTrackId?: string;
  audioFormat?: string;
  streamType?: 'full' | 'preview' | 'unavailable';
  supportedQualities?: StreamingQuality[];
  sourceUri: string;
  artworkUrl?: string;
  isPlayable: boolean;
  availabilityReason?: string;
  capabilities?: PlaybackCapabilities;
}

export interface AlbumDetail {
  id: string;
  title: string;
  artist: ArtistSummary;
  releaseDate?: string;
  artworkUrl?: string;
  tracks: Track[];
  description?: string;
}

export interface ArtistDetail {
  id: string;
  name: string;
  biography?: string;
  imageUrl?: string;
  popularTracks: Track[];
  albums: AlbumSummary[];
  singles: AlbumSummary[];
  relatedArtists: ArtistSummary[];
}

export interface PlaylistDetail {
  id: string;
  title: string;
  description?: string;
  ownerName: string;
  isEditable: boolean;
  artworkUrl?: string;
  tracks: Track[];
}

export interface SearchResults {
  tracks: Track[];
  albums: AlbumSummary[];
  artists: ArtistSummary[];
  playlists: PlaylistDetail[];
  genres: string[];
}

export type RepeatMode = 'off' | 'one' | 'all';

export type PlaybackStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'seeking'
  | 'ended'
  | 'error'
  | 'unavailable';

export type AudioErrorCode =
  | 'NETWORK'
  | 'DECODE'
  | 'UNSUPPORTED_FORMAT'
  | 'NOT_FOUND'
  | 'AUTOPLAY_BLOCKED'
  | 'EXPIRED_URL'
  | 'UNAVAILABLE'
  | 'UNKNOWN';

export interface PlaybackError {
  code: AudioErrorCode;
  message: string;
  recoverable: boolean;
  trackId?: string;
}

export interface QueueEntry {
  queueEntryId: string;
  track: Track;
  addedAt: number;
}

export interface PlaybackHistoryEntry {
  historyId: string;
  track: Track;
  startedAt: number;
  endedAt?: number;
  listenedMs: number;
  sourceType: TrackSourceType;
  skipped: boolean;
  completed: boolean;
}

export interface PlaybackState {
  status: PlaybackStatus;
  currentTrack: Track | null;
  currentQueueEntryId: string | null;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  bufferedMs: number;
  durationMs: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  error: PlaybackError | null;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  app: string;
  version: string;
  environment: string;
  database: 'connected' | 'disconnected';
}

export type PlaylistVisibility = 'private' | 'unlisted' | 'public';

export interface PlaylistEntry {
  entryId: string;
  track: Track;
  position: number;
  addedAt: number;
}

export interface UnifiedPlaylist {
  id: string;
  title: string;
  description?: string;
  ownerName: string;
  visibility: PlaylistVisibility;
  artworkUrl?: string;
  revision: number;
  isCollaborative: boolean;
  shareToken?: string;
  entries: PlaylistEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface SmartPlaylist {
  id: string;
  title: string;
  description: string;
  ruleSummary: string;
  tracks: Track[];
}

export interface LibraryCollection {
  id: string;
  name: string;
  description?: string;
  playlistIds: string[];
  pinned: boolean;
  createdAt: number;
}

export type LibraryEventType =
  | 'TRACK_LIKED'
  | 'TRACK_UNLIKED'
  | 'ALBUM_SAVED'
  | 'ALBUM_REMOVED'
  | 'ARTIST_FOLLOWED'
  | 'ARTIST_UNFOLLOWED'
  | 'PLAYLIST_CREATED'
  | 'PLAYLIST_UPDATED'
  | 'PLAYLIST_DELETED'
  | 'PLAYLIST_TRACK_ADDED'
  | 'PLAYLIST_TRACK_REMOVED'
  | 'PLAYLIST_REORDERED'
  | 'COLLECTION_UPDATED'
  | 'LIBRARY_UPDATED';

export const EQ_BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export type NormalizationMode = 'off' | 'quiet' | 'normal' | 'loud';
export type CompressionPreset = 'off' | 'light' | 'night' | 'speech';
export type VisualizerMode =
  | 'spectrum'
  | 'waveform'
  | 'circular'
  | 'oscilloscope'
  | 'minimal_bars'
  | 'channel_meters'
  | 'peak_meters';
export type AudioPerformanceMode = 'battery_saver' | 'balanced' | 'high_quality';

export interface EqualizerPreset {
  id: string;
  name: string;
  bands: number[]; // 10 gains in dB (-12 to +12)
  preampDb: number;
  isBuiltin: boolean;
}

export interface ToneControlSettings {
  bassDb: number; // -12 to +12
  trebleDb: number; // -12 to +12
}

export interface DynamicsSettings {
  enabled: boolean;
  preset: CompressionPreset;
  thresholdDb: number;
  ratio: number;
  attackSec: number;
  releaseSec: number;
  makeupGainDb: number;
}

export interface AudioOutputDevice {
  deviceId: string;
  label: string;
  isDefault: boolean;
}

export interface AudioCapabilities {
  equalizer: boolean;
  bassControl: boolean;
  trebleControl: boolean;
  stereoBalance: boolean;
  monoAudio: boolean;
  normalization: boolean;
  compression: boolean;
  crossfade: boolean;
  gaplessPlayback: 'sample_accurate' | 'reduced_gap' | 'unsupported';
  playbackSpeed: boolean;
  pitchPreservation: boolean;
  visualizer: boolean;
  outputDeviceSelection: boolean;
  losslessDecoding: boolean;
  hiResDecoding: boolean;
  directOutput: boolean;
  reason?: string;
}

export interface AudioDiagnostics {
  trackFormat: string | null;
  audioCodec: string | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  channelCount: number | null;
  processingSampleRateHz: number | null;
  playbackSpeed: number;
  outputDeviceLabel: string;
  equalizerActive: boolean;
  normalizationActive: boolean;
  normalizationGainDb: number;
  activeEffects: string[];
  peakLevelDb: number | null;
  headroomReductionDb: number;
  clippingDetected: boolean;
  processingLatencyMs: number | null;
  dspBypassed: boolean;
}

export interface AudioEnhancementSettings {
  dspBypass: boolean;
  equalizerEnabled: boolean;
  presetId: string;
  bands: number[];
  preampDb: number;
  autoHeadroom: boolean;
  tone: ToneControlSettings;
  stereoBalance: number; // -1 (left) to +1 (right)
  monoAudio: boolean;
  normalizationMode: NormalizationMode;
  dynamics: DynamicsSettings;
  crossfadeSeconds: number; // 0 (off) to 12
  gaplessEnabled: boolean;
  playbackSpeed: number; // 0.5 to 2.0
  preservesPitch: boolean;
  visualizerEnabled: boolean;
  visualizerMode: VisualizerMode;
  performanceMode: AudioPerformanceMode;
  preferredOutputDeviceId: string;
  activeProfileId: string;
}

export interface AudioEffectProfile {
  id: string;
  name: string;
  isBuiltin: boolean;
  settings: Partial<AudioEnhancementSettings>;
}

export type LyricsSyncType = 'none' | 'plain' | 'line' | 'word';
export type LyricsSourceType =
  | 'user_custom'
  | 'local_lrc'
  | 'embedded'
  | 'provider_synced'
  | 'provider_plain';
export type LyricsDisplayMode = 'compact' | 'standard' | 'fullscreen' | 'plain' | 'karaoke';
export type LyricsLoadStatus =
  | 'idle'
  | 'loading'
  | 'loaded'
  | 'instrumental'
  | 'unavailable'
  | 'restricted'
  | 'error';

export interface LyricsWord {
  startMs: number;
  endMs?: number;
  text: string;
}

export interface LyricsLine {
  id: string;
  startMs: number | null;
  endMs?: number | null;
  text: string;
  words?: LyricsWord[];
  translation?: string;
  transliteration?: string;
}

export interface LyricsDocument {
  id: string;
  trackId: string;
  providerId: string;
  providerLyricsId?: string;
  sourceType: LyricsSourceType;
  syncType: LyricsSyncType;
  language?: string;
  lines: LyricsLine[];
  plainText?: string;
  timingOffsetMs: number;
  attribution?: string;
  copyright?: string;
  isEditable: boolean;
  isExportable: boolean;
  isOfflineAvailable: boolean;
  matchConfidence: number;
  retrievedAt: number;
}

export interface LyricsSearchCandidate {
  id: string;
  providerId: string;
  title: string;
  artistName: string;
  albumTitle?: string;
  durationMs?: number;
  syncType: LyricsSyncType;
  language?: string;
  matchConfidence: number;
  attribution?: string;
  document: LyricsDocument;
}

export interface LyricsCapabilities {
  plain: boolean;
  lineSync: boolean;
  wordSync: boolean;
  translation: boolean;
  transliteration: boolean;
  timingAdjustment: boolean;
  clickToSeek: boolean;
  localStorage: boolean;
  offlineAvailable: boolean;
  editable: boolean;
  exportable: boolean;
}

export interface LyricsPreferences {
  preferredProvider: string;
  preferredLanguage: string;
  preferredTranslationLanguage: string;
  autoRetrieve: boolean;
  defaultDisplayMode: LyricsDisplayMode;
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  autoScroll: boolean;
  wordHighlight: boolean;
  showTranslation: boolean;
}

export type ExplorationMode = 'familiar' | 'balanced' | 'explore_more' | 'discover_new';

export type ListeningEventType =
  | 'TRACK_STARTED'
  | 'TRACK_COMPLETED'
  | 'TRACK_SKIPPED'
  | 'TRACK_REPLAYED'
  | 'TRACK_LIKED'
  | 'TRACK_UNLIKED'
  | 'ALBUM_SAVED'
  | 'ARTIST_FOLLOWED'
  | 'PLAYLIST_TRACK_ADDED'
  | 'RECOMMENDATION_DISPLAYED'
  | 'RECOMMENDATION_SELECTED'
  | 'RECOMMENDATION_DISMISSED';

export interface ListeningBehaviorEvent {
  eventId: string;
  trackId: string;
  artistNames: string[];
  genres: string[];
  language?: string;
  sourceType: TrackSourceType;
  eventType: ListeningEventType;
  listenedMs: number;
  durationMs: number;
  timestamp: number;
  isErrorInterruption?: boolean;
}

export interface UserTasteProfile {
  artistAffinities: Record<string, number>;
  genreAffinities: Record<string, number>;
  languageAffinities: Record<string, number>;
  dislikedTrackIds: string[];
  blockedArtistNames: string[];
  totalEventsProcessed: number;
  personalizationEnabled: boolean;
  explorationMode: ExplorationMode;
  updatedAt: number;
}

export interface RecommendationItem {
  track: Track;
  score: number;
  explanation: string;
  signals: string[];
}

export interface DailyMixCollection {
  id: string;
  title: string;
  subtitle: string;
  explanation: string;
  tracks: Track[];
  generatedAt: number;
  isOfflineCapable: boolean;
}

export interface RecommendationEvaluationMetrics {
  precisionAtK: number;
  recallAtK: number;
  ndcgAtK: number;
  hitRate: number;
  intraListDiversity: number;
  novelty: number;
}

export type PresenceStatus = 'online' | 'offline' | 'listening' | 'in_room' | 'invisible';
export type ActivityVisibility = 'everyone' | 'followers' | 'friends' | 'nobody';
export type FriendRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';
export type RoomRole = 'host' | 'co_host' | 'participant';

export interface SocialProfileSummary {
  userId: string;
  displayName: string;
  username?: string | null;
  bio?: string | null;
  artworkUrl?: string | null;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  isFriend: boolean;
  presence: PresenceStatus;
}

export interface FriendRequestItem {
  id: string;
  fromUserId: string;
  toUserId: string;
  fromDisplayName: string;
  status: FriendRequestStatus;
  createdAt: string;
}

export interface SocialNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ListeningRoomSummary {
  id: string;
  name: string;
  hostUserId: string;
  visibility: 'private' | 'invite_only' | 'friends';
  isPlaying: boolean;
  currentTrackId?: string | null;
  currentTrackTitle?: string | null;
  positionMs: number;
  revision: number;
  participantCount: number;
}

export interface SocialPrivacySettings {
  discoverable: boolean;
  activityVisibility: ActivityVisibility;
  showOnlineStatus: boolean;
  allowFriendRequests: boolean;
  allowRoomInvites: boolean;
}

export interface PodcastEpisode {
  id: string;
  podcastId: string;
  guid: string;
  title: string;
  description?: string;
  publishedAt?: string;
  durationMs: number;
  audioUrl: string;
  artworkUrl?: string;
  explicit?: boolean;
  completed?: boolean;
  positionMs?: number;
}

export interface PodcastShow {
  id: string;
  title: string;
  author?: string;
  description?: string;
  feedUrl?: string;
  artworkUrl?: string;
  language?: string;
  categories: string[];
  explicit?: boolean;
  subscribed: boolean;
  episodes: PodcastEpisode[];
}

export interface AudiobookChapter {
  id: string;
  bookId: string;
  title: string;
  index: number;
  startMs: number;
  durationMs: number;
  sourceUri: string;
}

export interface AudiobookItem {
  id: string;
  title: string;
  author?: string;
  narrator?: string;
  description?: string;
  genre?: string;
  language?: string;
  artworkUrl?: string;
  totalDurationMs: number;
  chapters: AudiobookChapter[];
  sourceType: 'local' | 'librivox' | 'archive';
  attribution?: string;
}

export interface SpokenAudioProgress {
  contentId: string;
  contentType: 'podcast_episode' | 'audiobook';
  title: string;
  chapterIndex?: number;
  positionMs: number;
  durationMs: number;
  completed: boolean;
  updatedAt: number;
}

export interface SpokenAudioBookmark {
  id: string;
  contentId: string;
  chapterIndex?: number;
  positionMs: number;
  title: string;
  note?: string;
  createdAt: number;
}

export type SleepTimerMode = 'off' | 'duration' | 'end_of_episode' | 'end_of_chapter' | 'end_of_track';

export interface SleepTimerState {
  mode: SleepTimerMode;
  remainingMs: number;
  isPaused: boolean;
}

export type DownloadStatus =
  | 'pending'
  | 'queued'
  | 'preparing'
  | 'waiting_for_network'
  | 'waiting_for_wifi'
  | 'waiting_for_storage'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'license_renewal_required'
  | 'removing'
  | 'removed';

export type OfflineContentCategory = 'music' | 'podcast' | 'audiobook';

export interface DownloadCapabilities {
  providerId: string;
  supportsPermanentDownload: boolean;
  supportsTemporaryOffline: boolean;
  supportsResume: boolean;
  requiresLicense: boolean;
  reason?: string;
}

export interface OfflineLicenseInfo {
  licenseId: string;
  providerId: string;
  expiresAt?: number;
  requiresRenewal: boolean;
}

export interface DownloadRecord {
  id: string;
  contentId: string;
  category: OfflineContentCategory;
  title: string;
  subtitle?: string;
  providerId: string;
  sourceUrl: string;
  status: DownloadStatus;
  quality: StreamingQuality;
  totalBytes: number | null;
  downloadedBytes: number;
  speedBytesPerSec: number;
  retryCount: number;
  sha256?: string;
  integrityVerified: boolean;
  etag?: string;
  lastModified?: string;
  license?: OfflineLicenseInfo;
  error?: string;
  createdAt: number;
  completedAt?: number;
  updatedAt: number;
}

export interface DownloadSettings {
  offlineMode: boolean;
  wifiOnly: boolean;
  maxConcurrentDownloads: number;
  storageBudgetMb: number;
  minFreeReserveMb: number;
  musicQuality: StreamingQuality;
  podcastQuality: StreamingQuality;
  audiobookQuality: StreamingQuality;
  smartDownloadsEnabled: boolean;
}

export interface StorageSummary {
  managedBytes: number;
  musicBytes: number;
  podcastBytes: number;
  audiobookBytes: number;
  cacheBytes: number;
  budgetBytes: number;
}

// ==========================================
// Phase 17: Cross-Device Sync & RELAX Connect
// ==========================================

export type DevicePresenceStatus = 'online' | 'away' | 'offline' | 'revoked';

export type DevicePlatformType =
  | 'web'
  | 'windows'
  | 'linux'
  | 'macos'
  | 'android'
  | 'ios';

export interface DeviceCapabilitySet {
  canPlayAudio: boolean;
  canReceiveRemoteCommands: boolean;
  canTransferPlayback: boolean;
  canSyncLibrary: boolean;
  canPlayLocalFiles: boolean;
  supportedFormats: string[];
  maxAudioQuality: StreamingQuality;
}

export interface RegisteredDeviceInfo {
  id: string;
  userId: string;
  deviceName: string;
  deviceType: DevicePlatformType;
  operatingSystem: string;
  appVersion: string;
  presenceStatus: DevicePresenceStatus;
  isAuthorized: boolean;
  isCurrentDevice?: boolean;
  isActivePlaybackDevice?: boolean;
  capabilities: DeviceCapabilitySet;
  lastConnectedAt: string;
  registeredAt: string;
}

export interface PairingCodeInfo {
  code: string;
  expiresAt: string;
  issuerDeviceId?: string | null;
  claimedByDeviceId?: string | null;
  used: boolean;
}

export type SyncEntityType =
  | 'liked_track'
  | 'saved_album'
  | 'followed_artist'
  | 'playlist'
  | 'playlist_entry'
  | 'listening_history'
  | 'podcast_progress'
  | 'audiobook_progress'
  | 'bookmark'
  | 'preference';

export type SyncActionType = 'upsert' | 'delete' | 'reorder' | 'merge';

export type SyncOperationStatus =
  | 'pending'
  | 'in_flight'
  | 'applied'
  | 'conflict'
  | 'failed';

export interface SyncOperation {
  operationId: string;
  deviceId: string;
  entityType: SyncEntityType;
  entityId: string;
  action: SyncActionType;
  payload: Record<string, unknown>;
  baseRevision: number;
  clientTimestamp: number;
  status: SyncOperationStatus;
  retryCount: number;
  errorMessage?: string | null;
}

export interface SyncConflictItem {
  conflictId: string;
  entityType: SyncEntityType;
  entityId: string;
  strategy: 'server_wins' | 'client_wins' | 'max_progress' | 'union_merge' | 'last_write_wins';
  resolutionSummary: string;
  resolvedAt: number;
}

export interface SyncPreferences {
  syncLibrary: boolean;
  syncPlaylists: boolean;
  syncListeningHistory: boolean;
  syncSpokenProgress: boolean;
  syncPreferences: boolean;
  wifiOnlySync: boolean;
  allowRemoteControl: boolean;
  localDiscoveryEnabled: boolean;
}

export interface SyncStatusSummary {
  accountId?: string | null;
  currentDeviceId: string;
  revision: number;
  pendingOperations: number;
  failedOperations: number;
  lastSyncedAt?: string | null;
  isOnline: boolean;
  isSyncing: boolean;
  conflictsResolved: number;
}

export interface DeletionTombstone {
  entityType: SyncEntityType;
  entityId: string;
  deletedAt: string;
  revision: number;
  deletedByDeviceId: string;
}

export type RemoteCommandType =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'seek'
  | 'next'
  | 'previous'
  | 'set_shuffle'
  | 'set_repeat'
  | 'set_speed'
  | 'set_queue'
  | 'play_track';

export interface RemoteCommandPayload {
  commandId: string;
  targetDeviceId: string;
  senderDeviceId: string;
  command: RemoteCommandType;
  positionSeconds?: number;
  shuffle?: boolean;
  repeatMode?: 'off' | 'all' | 'one';
  playbackSpeed?: number;
  trackId?: string;
  trackTitle?: string;
  trackArtist?: string;
  issuedAt: number;
}

export type HandoffStatus =
  | 'idle'
  | 'preparing'
  | 'transferring'
  | 'resumed'
  | 'confirmed'
  | 'failed'
  | 'rolled_back';

export interface HandoffState {
  handoffId: string;
  fromDeviceId: string;
  toDeviceId: string;
  status: HandoffStatus;
  trackId?: string | null;
  trackTitle?: string | null;
  trackArtist?: string | null;
  positionSeconds: number;
  wasPlaying: boolean;
  errorMessage?: string | null;
  updatedAt: number;
}

export interface ConnectSessionState {
  activeDeviceId?: string | null;
  activeDeviceName?: string | null;
  trackId?: string | null;
  trackTitle?: string | null;
  trackArtist?: string | null;
  positionSeconds: number;
  durationSeconds: number;
  isPlaying: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  playbackSpeed: number;
  revision: number;
  updatedAt: string;
}

export interface SyncDiagnosticEntry {
  id: string;
  timestamp: number;
  level: 'info' | 'warn' | 'error';
  category: 'outbox' | 'delta' | 'conflict' | 'connect' | 'handoff';
  message: string;
}

// ==========================================
// Phase 18: Native Platform Integration
// ==========================================

export type PlatformOS =
  | 'windows'
  | 'linux'
  | 'macos'
  | 'android'
  | 'ios'
  | 'web';

export type PlatformRuntime = 'tauri' | 'capacitor' | 'browser';

export type PlatformFormFactor = 'desktop' | 'mobile' | 'tablet' | 'web';

export interface PlatformEnvironment {
  os: PlatformOS;
  runtime: PlatformRuntime;
  formFactor: PlatformFormFactor;
  appVersion: string;
  osVersion?: string;
  isNativeShell: boolean;
}

export type CapabilitySupportLevel =
  | 'supported'
  | 'partial'
  | 'platform_dependent'
  | 'permission_dependent'
  | 'unsupported';

export interface PlatformCapabilities {
  nativeAudioPlayback: CapabilitySupportLevel;
  backgroundAudio: CapabilitySupportLevel;
  lockScreenControls: CapabilitySupportLevel;
  systemMediaControls: CapabilitySupportLevel;
  bluetoothMediaCommands: CapabilitySupportLevel;
  globalShortcuts: CapabilitySupportLevel;
  systemTray: CapabilitySupportLevel;
  nativeNotifications: CapabilitySupportLevel;
  backgroundDownloads: CapabilitySupportLevel;
  localFileAccess: CapabilitySupportLevel;
  folderAccess: CapabilitySupportLevel;
  externalStorage: CapabilitySupportLevel;
  secureCredentialStorage: CapabilitySupportLevel;
  audioOutputSelection: CapabilitySupportLevel;
  deepLinking: CapabilitySupportLevel;
  networkClassification: CapabilitySupportLevel;
  batteryStatus: CapabilitySupportLevel;
  powerManagement: CapabilitySupportLevel;
}

export type AudioFocusState =
  | 'gained'
  | 'lost_transient'
  | 'lost_transient_can_duck'
  | 'lost_permanent';

export type AudioRouteKind =
  | 'default'
  | 'built_in_speaker'
  | 'wired_headphones'
  | 'bluetooth_headphones'
  | 'bluetooth_speaker'
  | 'usb_audio'
  | 'external_interface'
  | 'hdmi';

export interface AudioRouteInfo {
  id: string;
  label: string;
  kind: AudioRouteKind;
  isDefault: boolean;
  isActive: boolean;
}

export type AppLifecycleState =
  | 'starting'
  | 'foreground'
  | 'background'
  | 'minimized'
  | 'suspended'
  | 'resuming'
  | 'closing'
  | 'terminated';

export type PowerMode = 'battery_saver' | 'balanced' | 'performance';

export type NetworkConnectionType =
  | 'wifi'
  | 'ethernet'
  | 'cellular'
  | 'unknown'
  | 'offline';

export interface NetworkInfo {
  isOnline: boolean;
  connectionType: NetworkConnectionType;
  isMetered: boolean;
}

export type PlatformPermissionName =
  | 'files'
  | 'folders'
  | 'notifications'
  | 'local_network'
  | 'background_playback'
  | 'bluetooth'
  | 'external_storage';

export type PermissionStatus = 'granted' | 'denied' | 'prompt' | 'unavailable';

export interface DeepLinkRoute {
  scheme: string;
  kind:
    | 'track'
    | 'album'
    | 'artist'
    | 'playlist'
    | 'podcast'
    | 'episode'
    | 'audiobook'
    | 'profile'
    | 'pairing'
    | 'auth_callback';
  id: string;
  rawUrl: string;
}

export type PlatformEventType =
  | 'PLATFORM_INITIALIZED'
  | 'PLATFORM_CAPABILITIES_UPDATED'
  | 'APPLICATION_FOREGROUNDED'
  | 'APPLICATION_BACKGROUNDED'
  | 'APPLICATION_SUSPENDED'
  | 'APPLICATION_RESUMED'
  | 'MEDIA_COMMAND_RECEIVED'
  | 'AUDIO_FOCUS_LOST'
  | 'AUDIO_FOCUS_GAINED'
  | 'AUDIO_INTERRUPTION_STARTED'
  | 'AUDIO_INTERRUPTION_ENDED'
  | 'AUDIO_ROUTE_CHANGED'
  | 'HEADPHONES_DISCONNECTED'
  | 'NATIVE_NOTIFICATION_RECEIVED'
  | 'NATIVE_DOWNLOAD_UPDATED'
  | 'STORAGE_PERMISSION_CHANGED'
  | 'NETWORK_CHANGED'
  | 'POWER_MODE_CHANGED'
  | 'DEEP_LINK_RECEIVED'
  | 'NATIVE_SERVICE_FAILED';

export interface PlatformEvent {
  type: PlatformEventType;
  timestamp: number;
  detail?: Record<string, unknown>;
}

export interface CrashRecoverySnapshot {
  savedAt: number;
  trackId: string | null;
  positionMs: number;
  wasPlaying: boolean;
  queueLength: number;
  pendingSyncCount: number;
  cleanShutdown: boolean;
}
