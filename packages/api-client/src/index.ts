import type {
  ConnectSessionState,
  DeletionTombstone,
  DevicePlatformType,
  HandoffState,
  HealthResponse,
  PairingCodeInfo,
  ProviderHealthStatus,
  ProviderSummary,
  RegisteredDeviceInfo,
  RemoteCommandPayload,
  StreamingQuality,
  SyncConflictItem,
  SyncOperation,
  SyncPreferences,
  SyncStatusSummary,
  Track,
} from '@relax/shared-types';

export interface StreamingSearchApiResponse {
  query: string;
  tracks: Track[];
  failedProviders: string[];
}

export interface StreamResolutionApiResponse {
  url: string;
  quality: StreamingQuality;
  streamType: 'full' | 'preview';
  providerId: string;
  providerTrackId: string;
}

export interface ProviderHealthApiResponse {
  providerId: string;
  status: ProviderHealthStatus;
  latencyMs?: number;
  message?: string;
}

export interface DiscoveryFeedSectionResponse {
  id: string;
  title: string;
  description: string;
  contentType: 'tracks' | 'charts' | 'collections';
  tracks: Track[];
  source: string;
  updatedAt: string;
  available: boolean;
  error?: string;
}

export interface ExploreTaxonomyResponse {
  genres: string[];
  moods: string[];
  indianLanguages: string[];
  internationalLanguages: string[];
  regions: string[];
}

export interface DiscoveryPreferences {
  preferredLanguages: string[];
  preferredRegions: string[];
  preferredGenres: string[];
  allowExplicit: boolean;
  indieDiscovery: boolean;
  localDiscovery: boolean;
  hiddenTrackIds: string[];
  hiddenArtistIds: string[];
}

export interface AuthResponse {
  userId: string;
  displayName: string;
  email: string;
  isVerified: boolean;
  sessionId: string;
  accessToken: string;
  expiresAt: string;
  emailDeliveryConfigured: boolean;
}

export interface UserProfile {
  userId: string;
  email: string;
  isVerified: boolean;
  displayName: string;
  username?: string | null;
  bio?: string | null;
  artworkUrl?: string | null;
  preferredLanguage?: string | null;
  preferredRegion?: string | null;
  visibility: 'private' | 'public';
  authProvider?: string;
  createdAt?: string | null;
}

export interface PrivacySettings {
  profileVisibility: 'private' | 'public';
  playlistDefaultVisibility: 'private' | 'public';
  recordListeningHistory: boolean;
  recordSearchHistory: boolean;
}

export interface AuthSessionItem {
  id: string;
  deviceName: string;
  platform: string;
  revoked: boolean;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface UserDeviceItem {
  id: string;
  name: string;
  platform: string;
  appVersion: string;
  lastActiveAt: string;
}

export interface LyricsApiResult {
  providerId: string;
  providerLyricsId: string;
  title: string;
  artistName: string;
  albumTitle?: string | null;
  durationMs?: number | null;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental: boolean;
  attribution: string;
}

export class RelaxApiClient {
  private readonly cleanBase: string;
  private accessToken: string | null = null;
  private refreshInFlight: Promise<AuthResponse> | null = null;

  constructor(baseUrl: string) {
    this.cleanBase = baseUrl.replace(/\/$/, '');
  }

  setAccessToken(token: string | null): void {
    this.accessToken = token;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  private async parseJsonSafe<T>(response: Response, contextLabel: string): Promise<T> {
    const contentType = response.headers.get('content-type') ?? '';
    const text = await response.text();
    if (!text.trim()) {
      throw new Error(`${contextLabel}: empty response from server.`);
    }
    const looksHtml =
      contentType.includes('text/html') ||
      text.trimStart().startsWith('<!') ||
      text.trimStart().toLowerCase().startsWith('<html');
    if (looksHtml) {
      throw new Error(`${contextLabel}: unexpected HTML response from server.`);
    }
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(`${contextLabel}: invalid server response.`);
    }
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit = {},
    retryAfterRefresh = false,
  ): Promise<T> {
    const startupRequest = path === '/users/me' || path === '/users/me/music-preferences' ||
      path === '/auth/refresh' || path.startsWith('/auth/google/');
    const controller = startupRequest && !init.signal ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 15000) : undefined;
    try {
      return await this.sendJson<T>(path, controller ? { ...init, signal: controller.signal } : init, retryAfterRefresh);
    } finally {
      clearTimeout(timer);
    }
  }

  private async sendJson<T>(path: string, init: RequestInit, retryAfterRefresh: boolean): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.accessToken && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }
    const response = await fetch(`${this.cleanBase}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    if (response.status === 401 && !retryAfterRefresh && !path.startsWith('/auth/')) {
      try {
        await this.refreshSession();
        return await this.requestJson<T>(path, init, true);
      } catch {
        // Fall through to normal error handling
      }
    }
    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const err = await this.parseJsonSafe<{ detail?: string }>(response, detail);
        if (err?.detail) detail = err.detail;
      } catch {
        // ignore non-JSON error body
      }
      const error = new Error(detail) as Error & { status?: number };
      error.status = response.status;
      throw error;
    }
    if (response.status === 204) {
      return undefined as T;
    }
    return this.parseJsonSafe<T>(response, 'Request failed');
  }

  async getHealth(): Promise<HealthResponse> {
    const response = await fetch(`${this.cleanBase}/health`);
    if (!response.ok) {
      throw new Error(`Health check failed with status ${response.status}`);
    }
    return this.parseJsonSafe<HealthResponse>(response, 'Health check failed');
  }

  async listProviders(): Promise<ProviderSummary[]> {
    const response = await fetch(`${this.cleanBase}/streaming/providers`);
    if (!response.ok) {
      throw new Error(`Failed to fetch providers (${response.status})`);
    }
    return this.parseJsonSafe<ProviderSummary[]>(response, 'Provider list failed');
  }

  async toggleProvider(providerId: string, enabled: boolean): Promise<ProviderSummary> {
    const response = await fetch(`${this.cleanBase}/streaming/providers/${encodeURIComponent(providerId)}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    });
    if (!response.ok) {
      throw new Error(`Failed to toggle provider (${response.status})`);
    }
    return this.parseJsonSafe<ProviderSummary>(response, 'Toggle provider failed');
  }

  async checkProviderHealth(providerId: string): Promise<ProviderHealthApiResponse> {
    const response = await fetch(`${this.cleanBase}/streaming/providers/${encodeURIComponent(providerId)}/health`);
    if (!response.ok) {
      throw new Error(`Health check failed (${response.status})`);
    }
    return this.parseJsonSafe<ProviderHealthApiResponse>(response, 'Provider health failed');
  }

  async searchStreaming(
    query: string,
    options?: { providerId?: string; limit?: number; signal?: AbortSignal }
  ): Promise<StreamingSearchApiResponse> {
    const params = new URLSearchParams({ q: query });
    if (options?.providerId) params.set('provider_id', options.providerId);
    if (options?.limit) params.set('limit', String(options.limit));
    const response = await fetch(`${this.cleanBase}/streaming/search?${params.toString()}`, {
      signal: options?.signal,
    });
    if (!response.ok) {
      throw new Error(`Streaming search failed (${response.status})`);
    }
    return this.parseJsonSafe<StreamingSearchApiResponse>(response, 'Streaming search failed');
  }

  async resolveStreamUrl(
    providerId: string,
    trackId: string,
    quality: StreamingQuality = 'auto'
  ): Promise<StreamResolutionApiResponse> {
    const params = new URLSearchParams({ quality });
    const response = await fetch(
      `${this.cleanBase}/streaming/tracks/${encodeURIComponent(providerId)}/${encodeURIComponent(trackId)}/stream?${params.toString()}`
    );
    if (!response.ok) {
      throw new Error(`Stream resolution failed (${response.status})`);
    }
    return this.parseJsonSafe<StreamResolutionApiResponse>(response, 'Stream resolution failed');
  }

  async clearStreamingCache(): Promise<{ clearedEntries: number }> {
    const response = await fetch(`${this.cleanBase}/streaming/cache`, { method: 'DELETE' });
    if (!response.ok) {
      throw new Error(`Failed to clear cache (${response.status})`);
    }
    return response.json() as Promise<{ clearedEntries: number }>;
  }

  async getDiscoveryHome(refresh = false): Promise<DiscoveryFeedSectionResponse[]> {
    const response = await fetch(`${this.cleanBase}/discovery/home?refresh=${String(refresh)}`);
    if (!response.ok) throw new Error(`Failed to load home discovery (${response.status})`);
    return response.json() as Promise<DiscoveryFeedSectionResponse[]>;
  }

  async getExploreTaxonomy(): Promise<ExploreTaxonomyResponse> {
    const response = await fetch(`${this.cleanBase}/discovery/explore`);
    if (!response.ok) throw new Error(`Failed to load explore taxonomy (${response.status})`);
    return response.json() as Promise<ExploreTaxonomyResponse>;
  }

  async getTrendingDiscovery(
    timeRange = 'week',
    genre?: string,
    limit = 15
  ): Promise<DiscoveryFeedSectionResponse> {
    const params = new URLSearchParams({ time_range: timeRange, limit: String(limit) });
    if (genre) params.set('genre', genre);
    const response = await fetch(`${this.cleanBase}/discovery/trending?${params.toString()}`);
    if (!response.ok) throw new Error(`Failed to load trending (${response.status})`);
    return response.json() as Promise<DiscoveryFeedSectionResponse>;
  }

  async getCategoryDiscovery(
    category: 'genres' | 'moods' | 'languages',
    value: string,
    limit = 12
  ): Promise<DiscoveryFeedSectionResponse> {
    const response = await fetch(
      `${this.cleanBase}/discovery/${category}/${encodeURIComponent(value)}?limit=${limit}`
    );
    if (!response.ok) throw new Error(`Failed to load ${category} (${response.status})`);
    return response.json() as Promise<DiscoveryFeedSectionResponse>;
  }

  async getRadioTracks(seedType: string, seedValue: string, limit = 15): Promise<{ tracks: Track[] }> {
    const params = new URLSearchParams({
      seed_type: seedType,
      seed_value: seedValue,
      limit: String(limit),
    });
    const response = await fetch(`${this.cleanBase}/discovery/radio?${params.toString()}`);
    if (!response.ok) throw new Error(`Failed to start radio (${response.status})`);
    return response.json() as Promise<{ tracks: Track[] }>;
  }

  async getDiscoveryPreferences(): Promise<DiscoveryPreferences> {
    const response = await fetch(`${this.cleanBase}/discovery/preferences`);
    if (!response.ok) throw new Error(`Failed to load discovery preferences (${response.status})`);
    return response.json() as Promise<DiscoveryPreferences>;
  }

  async updateDiscoveryPreferences(prefs: DiscoveryPreferences): Promise<DiscoveryPreferences> {
    const response = await fetch(`${this.cleanBase}/discovery/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    });
    if (!response.ok) throw new Error(`Failed to update preferences (${response.status})`);
    return response.json() as Promise<DiscoveryPreferences>;
  }

  async resetDiscoveryPreferences(): Promise<DiscoveryPreferences> {
    const response = await fetch(`${this.cleanBase}/discovery/preferences/reset`, { method: 'POST' });
    if (!response.ok) throw new Error(`Failed to reset preferences (${response.status})`);
    return response.json() as Promise<DiscoveryPreferences>;
  }

  async submitDiscoveryFeedback(payload: {
    trackId?: string;
    artistId?: string;
    feedbackType: 'interested' | 'not_interested' | 'hide_track' | 'hide_artist';
  }): Promise<DiscoveryPreferences> {
    const response = await fetch(`${this.cleanBase}/discovery/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(`Failed to submit feedback (${response.status})`);
    return response.json() as Promise<DiscoveryPreferences>;
  }

  async register(payload: {
    displayName: string;
    email: string;
    password: string;
    passwordConfirm: string;
    acceptTerms: boolean;
    deviceName?: string;
    platform?: string;
  }): Promise<AuthResponse> {
    const res = await this.requestJson<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.accessToken = res.accessToken;
    return res;
  }

  async login(payload: {
    email: string;
    password: string;
    rememberMe?: boolean;
    deviceName?: string;
    platform?: string;
  }): Promise<AuthResponse> {
    const res = await this.requestJson<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.accessToken = res.accessToken;
    return res;
  }

  async getGoogleAuthStatus(): Promise<{ configured: boolean; clientId: string | null }> {
    return this.requestJson('/auth/google/status');
  }

  async loginWithGoogle(payload: {
    idToken: string;
    rememberMe?: boolean;
    deviceName?: string;
    platform?: string;
  }): Promise<AuthResponse> {
    const res = await this.requestJson<AuthResponse>('/auth/google/token', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    this.accessToken = res.accessToken;
    return res;
  }

  async logout(): Promise<{ loggedOut: boolean }> {
    const res = await this.requestJson<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
    });
    this.accessToken = null;
    return res;
  }

  async refreshSession(): Promise<AuthResponse> {
    if (this.refreshInFlight) {
      return this.refreshInFlight;
    }
    this.refreshInFlight = (async () => {
      try {
        const res = await this.requestJson<AuthResponse>(
          '/auth/refresh',
          { method: 'POST' },
          true,
        );
        this.accessToken = res.accessToken;
        return res;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  async forgotPassword(email: string): Promise<{ message: string; emailDeliveryConfigured: boolean }> {
    return this.requestJson('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async resetPassword(token: string, newPassword: string): Promise<{ reset: boolean }> {
    return this.requestJson('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword }),
    });
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ changed: boolean }> {
    return this.requestJson('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  async listSessions(): Promise<AuthSessionItem[]> {
    return this.requestJson('/auth/sessions');
  }

  async revokeSessions(payload: { sessionId?: string; revokeAll?: boolean }): Promise<{ revokedCount: number }> {
    return this.requestJson('/auth/sessions/revoke', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getMe(skipAutoRefresh = false): Promise<UserProfile> {
    return this.requestJson('/users/me', {}, skipAutoRefresh);
  }

  async updateProfile(payload: {
    displayName?: string;
    username?: string | null;
    bio?: string | null;
    preferredLanguage?: string | null;
    preferredRegion?: string | null;
    visibility?: 'private' | 'public';
  }): Promise<UserProfile> {
    return this.requestJson('/users/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  async getMusicPreferences(): Promise<{
    onboardingCompleted: boolean;
    onboardingVersion: number;
    onboardingCurrentStep: number;
    onboardingCompletedAt: string | null;
    preferredLanguages: string[];
    primaryLanguage: string | null;
    favoriteArtists: string[];
    preferredGenres: string[];
    strictLanguageFiltering: boolean;
    preferencesUpdatedAt: string | null;
  }> {
    return this.requestJson('/users/me/music-preferences');
  }

  async updateMusicPreferences(payload: {
    onboardingCompleted?: boolean;
    onboardingVersion?: number;
    onboardingCurrentStep?: number;
    preferredLanguages?: string[];
    favoriteArtists?: string[];
    preferredGenres?: string[];
    strictLanguageFiltering?: boolean;
  }): Promise<{
    onboardingCompleted: boolean;
    onboardingVersion: number;
    onboardingCurrentStep: number;
    onboardingCompletedAt: string | null;
    preferredLanguages: string[];
    primaryLanguage: string | null;
    favoriteArtists: string[];
    preferredGenres: string[];
    strictLanguageFiltering: boolean;
    preferencesUpdatedAt: string | null;
  }> {
    return this.requestJson('/users/me/music-preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async getPrivacy(): Promise<PrivacySettings> {
    return this.requestJson('/users/me/privacy');
  }

  async updatePrivacy(payload: PrivacySettings): Promise<PrivacySettings> {
    return this.requestJson('/users/me/privacy', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  async listDevices(): Promise<UserDeviceItem[]> {
    return this.requestJson('/users/me/devices');
  }

  async removeDevice(deviceId: string): Promise<{ deleted: boolean }> {
    return this.requestJson(`/users/me/devices/${encodeURIComponent(deviceId)}`, {
      method: 'DELETE',
    });
  }

  async exportUserData(): Promise<Record<string, unknown>> {
    return this.requestJson('/users/me/export');
  }

  async deleteAccount(password: string, confirm: boolean): Promise<{ deleted: boolean }> {
    const res = await this.requestJson<{ deleted: boolean }>('/users/me/delete', {
      method: 'POST',
      body: JSON.stringify({ password, confirm }),
    });
    this.accessToken = null;
    return res;
  }

  async resolveLyrics(params: {
    title: string;
    artist: string;
    album?: string;
    durationSec?: number;
    trackId?: string;
  }): Promise<LyricsApiResult | null> {
    const qs = new URLSearchParams({ title: params.title, artist: params.artist });
    if (params.album) qs.set('album', params.album);
    if (params.durationSec && params.durationSec > 0) {
      qs.set('duration_sec', String(Math.round(params.durationSec)));
    }
    if (params.trackId) qs.set('track_id', params.trackId);
    return this.requestJson<LyricsApiResult | null>(`/lyrics/resolve?${qs.toString()}`);
  }

  async searchLyrics(query: string): Promise<LyricsApiResult[]> {
    return this.requestJson<LyricsApiResult[]>(`/lyrics/search?q=${encodeURIComponent(query)}`);
  }

  async submitLyricsFeedback(payload: {
    trackId: string;
    providerId: string;
    reason: string;
    notes?: string;
  }): Promise<{ recorded: boolean }> {
    return this.requestJson('/lyrics/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async postBehaviorEvent(payload: {
    eventId: string;
    trackId: string;
    artistNames: string[];
    genres: string[];
    language?: string;
    eventType: string;
    listenedMs: number;
    durationMs: number;
    isErrorInterruption?: boolean;
  }): Promise<{ recorded: boolean; totalEventsProcessed: number }> {
    return this.requestJson('/recommendations/events', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getTasteProfile(): Promise<{
    artistAffinities: Record<string, number>;
    genreAffinities: Record<string, number>;
    languageAffinities: Record<string, number>;
    dislikedTrackIds: string[];
    blockedArtistNames: string[];
    personalizationEnabled: boolean;
    explorationMode: string;
    totalEventsProcessed: number;
  }> {
    return this.requestJson('/recommendations/taste-profile');
  }

  async resetTasteProfile(): Promise<void> {
    await this.requestJson('/recommendations/taste-profile/reset', { method: 'POST' });
  }

  async searchSocialUsers(query: string): Promise<Array<{
    userId: string;
    displayName: string;
    username?: string | null;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    isFriend: boolean;
    presence: string;
  }>> {
    return this.requestJson(`/social/users/search?q=${encodeURIComponent(query)}`);
  }

  async followUser(userId: string): Promise<{ following: boolean }> {
    return this.requestJson(`/social/follow/${encodeURIComponent(userId)}`, { method: 'POST' });
  }

  async unfollowUser(userId: string): Promise<{ following: boolean }> {
    return this.requestJson(`/social/follow/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  }

  async sendFriendRequest(targetUserId: string): Promise<{ id: string; status: string }> {
    return this.requestJson('/social/friend-requests', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  }

  async respondFriendRequest(requestId: string, action: 'accept' | 'decline'): Promise<{ id: string; status: string }> {
    return this.requestJson(`/social/friend-requests/${encodeURIComponent(requestId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  }

  async listFriends(): Promise<Array<{
    userId: string;
    displayName: string;
    username?: string | null;
    followersCount: number;
    followingCount: number;
    isFollowing: boolean;
    isFriend: boolean;
    presence: string;
  }>> {
    return this.requestJson('/social/friends');
  }

  async listPendingFriendRequests(): Promise<Array<{
    id: string;
    fromUserId: string;
    toUserId: string;
    fromDisplayName: string;
    status: string;
    createdAt: string;
  }>> {
    return this.requestJson('/social/friend-requests');
  }

  async listSocialNotifications(): Promise<Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    read: boolean;
    createdAt: string;
  }>> {
    return this.requestJson('/social/notifications');
  }

  async markAllSocialNotificationsRead(): Promise<{ ok: boolean }> {
    return this.requestJson('/social/notifications/read-all', { method: 'POST' });
  }

  async listListeningRooms(): Promise<Array<{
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
  }>> {
    return this.requestJson('/social/rooms');
  }

  async createListeningRoom(name: string, visibility: 'private' | 'invite_only' | 'friends' = 'invite_only'): Promise<{
    id: string;
    name: string;
    hostUserId: string;
    visibility: 'private' | 'invite_only' | 'friends';
    isPlaying: boolean;
    positionMs: number;
    revision: number;
    participantCount: number;
  }> {
    return this.requestJson('/social/rooms', {
      method: 'POST',
      body: JSON.stringify({ name, visibility }),
    });
  }

  async joinListeningRoom(roomId: string): Promise<{ joined: boolean; roomId: string; revision: number }> {
    return this.requestJson(`/social/rooms/${encodeURIComponent(roomId)}/join`, { method: 'POST' });
  }

  async leaveListeningRoom(roomId: string): Promise<{ left: boolean }> {
    return this.requestJson(`/social/rooms/${encodeURIComponent(roomId)}/leave`, { method: 'POST' });
  }

  async discoverPodcasts(q = 'technology'): Promise<Array<{
    id: string;
    title: string;
    author?: string;
    feedUrl: string;
    artworkUrl?: string;
    categories: string[];
    subscribed: boolean;
    episodes: unknown[];
  }>> {
    return this.requestJson(`/podcasts/discover?q=${encodeURIComponent(q)}`);
  }

  async listPodcastSubscriptions(): Promise<unknown[]> {
    return this.requestJson('/podcasts/subscriptions');
  }

  async subscribePodcastFeed(feedUrl: string): Promise<{ id: string; title: string; episodeCount: number }> {
    return this.requestJson('/podcasts/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ feedUrl }),
    });
  }

  async previewPodcastFeed(feedUrl: string): Promise<{
    feedUrl: string;
    title: string;
    author?: string;
    description: string;
    episodeCount: number;
  }> {
    return this.requestJson('/podcasts/feeds/preview', {
      method: 'POST',
      body: JSON.stringify({ feedUrl }),
    });
  }

  async importOpml(opmlXml: string): Promise<{ feeds: Array<{ title: string; feedUrl: string }>; count: number }> {
    return this.requestJson('/podcasts/opml/import', {
      method: 'POST',
      body: JSON.stringify({ opmlXml }),
    });
  }

  async exportOpml(): Promise<{ opmlXml: string }> {
    return this.requestJson('/podcasts/opml/export');
  }

  async discoverAudiobooks(q = ''): Promise<unknown[]> {
    return this.requestJson(`/audiobooks/discover?q=${encodeURIComponent(q)}`);
  }

  async listAudiobookLibrary(): Promise<unknown[]> {
    return this.requestJson('/audiobooks/library');
  }

  async listDownloadCapabilities(): Promise<Array<{
    providerId: string;
    supportsPermanentDownload: boolean;
    supportsTemporaryOffline: boolean;
    supportsResume: boolean;
    requiresLicense: boolean;
    reason?: string;
  }>> {
    return this.requestJson('/downloads/capabilities');
  }

  async authorizeDownload(payload: {
    contentId: string;
    providerId: string;
    sourceUrl: string;
  }): Promise<{ authorized: boolean; contentId: string; sourceUrl: string }> {
    return this.requestJson('/downloads/authorize', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // Phase 17: Sync & RELAX Connect
  async getSyncStatus(deviceId: string): Promise<SyncStatusSummary> {
    return this.requestJson(`/sync/status?deviceId=${encodeURIComponent(deviceId)}`);
  }

  async getSyncPreferences(): Promise<SyncPreferences> {
    return this.requestJson('/sync/preferences');
  }

  async updateSyncPreferences(
    patch: Partial<SyncPreferences>,
  ): Promise<SyncPreferences> {
    return this.requestJson('/sync/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async getSyncSnapshot(sinceRevision = 0): Promise<{
    revision: number;
    lastSyncedAt?: string | null;
    preferences: SyncPreferences;
    likedTrackIds: string[];
    savedAlbumIds: string[];
    followedArtistIds: string[];
    playlists: Array<{ id: string; title: string; revision: number; visibility: string }>;
    tombstones: DeletionTombstone[];
  }> {
    return this.requestJson(`/sync/snapshot?sinceRevision=${sinceRevision}`);
  }

  async pushSyncOperations(operations: SyncOperation[]): Promise<{
    revision: number;
    appliedOperationIds: string[];
    conflicts: SyncConflictItem[];
    lastSyncedAt: string;
  }> {
    return this.requestJson('/sync/operations', {
      method: 'POST',
      body: JSON.stringify({ operations }),
    });
  }

  async listConnectDevices(): Promise<RegisteredDeviceInfo[]> {
    return this.requestJson('/connect/devices');
  }

  async registerConnectDevice(payload: {
    deviceId?: string;
    deviceName: string;
    deviceType: DevicePlatformType;
    operatingSystem: string;
    appVersion?: string;
    canPlayAudio?: boolean;
    canReceiveRemoteCommands?: boolean;
    canTransferPlayback?: boolean;
    canSyncLibrary?: boolean;
    canPlayLocalFiles?: boolean;
    supportedFormats?: string[];
    maxAudioQuality?: StreamingQuality;
  }): Promise<RegisteredDeviceInfo> {
    return this.requestJson('/connect/devices/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateConnectDevice(
    deviceId: string,
    patch: { deviceName?: string; presenceStatus?: 'online' | 'away' | 'offline' },
  ): Promise<RegisteredDeviceInfo> {
    return this.requestJson(`/connect/devices/${encodeURIComponent(deviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async revokeConnectDevice(
    deviceId: string,
  ): Promise<{ revoked: boolean; deviceId: string }> {
    return this.requestJson(
      `/connect/devices/${encodeURIComponent(deviceId)}/revoke`,
      { method: 'POST' },
    );
  }

  async createPairingCode(issuerDeviceId?: string): Promise<PairingCodeInfo> {
    return this.requestJson('/connect/pairing/create', {
      method: 'POST',
      body: JSON.stringify({ issuerDeviceId }),
    });
  }

  async claimPairingCode(payload: {
    code: string;
    deviceName: string;
    deviceType: DevicePlatformType;
    operatingSystem: string;
  }): Promise<{ paired: boolean; device: RegisteredDeviceInfo }> {
    return this.requestJson('/connect/pairing/claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getConnectSession(): Promise<ConnectSessionState> {
    return this.requestJson('/connect/session');
  }

  async updateConnectSession(
    patch: Partial<{
      activeDeviceId: string | null;
      trackId: string | null;
      trackTitle: string | null;
      trackArtist: string | null;
      positionSeconds: number;
      durationSeconds: number;
      isPlaying: boolean;
      shuffle: boolean;
      repeatMode: 'off' | 'all' | 'one';
      playbackSpeed: number;
    }>,
  ): Promise<ConnectSessionState> {
    return this.requestJson('/connect/session', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  }

  async sendRemoteCommand(
    payload: Omit<RemoteCommandPayload, 'issuedAt'>,
  ): Promise<{ accepted: boolean; session: ConnectSessionState }> {
    return this.requestJson('/connect/commands', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async transferPlaybackHandoff(payload: {
    fromDeviceId: string;
    toDeviceId: string;
    trackId?: string | null;
    trackTitle?: string | null;
    trackArtist?: string | null;
    positionSeconds: number;
    wasPlaying: boolean;
    confirmImmediate?: boolean;
  }): Promise<{ handoff: HandoffState; session: ConnectSessionState }> {
    return this.requestJson('/connect/handoff', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // v1.1.0: Spotify Catalog Expansion & New Releases
  async getSpotifyStatus(): Promise<{
    clientIdConfigured: boolean;
    clientSecretConfigured: boolean;
    oauthConnected: boolean;
    subscriptionTier: 'premium' | 'free' | 'unknown';
    displayName?: string | null;
    market: string;
    scopes: string[];
    lastRefreshAt?: number | null;
    rateLimitedUntil?: number | null;
  }> {
    return this.requestJson('/spotify/status');
  }

  async startSpotifyPkce(
    redirectUri: string,
  ): Promise<{ authorizeUrl: string; state: string }> {
    return this.requestJson('/spotify/oauth/start', {
      method: 'POST',
      body: JSON.stringify({ redirectUri }),
    });
  }

  async completeSpotifyPkce(code: string, state: string): Promise<Record<string, unknown>> {
    return this.requestJson('/spotify/oauth/callback', {
      method: 'POST',
      body: JSON.stringify({ code, state }),
    });
  }

  async disconnectSpotify(): Promise<Record<string, unknown>> {
    return this.requestJson('/spotify/oauth/disconnect', { method: 'POST' });
  }

  async searchSpotifyCatalog(params: {
    q: string;
    types?: string;
    market?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    query: string;
    market: string;
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    tracks: Track[];
    albums: unknown[];
    artists: unknown[];
    playlists: unknown[];
  }> {
    const qs = new URLSearchParams({
      q: params.q,
      types: params.types ?? 'track,album,artist,playlist',
      market: params.market ?? 'IN',
      limit: String(params.limit ?? 20),
      offset: String(params.offset ?? 0),
    });
    return this.requestJson(`/spotify/search?${qs.toString()}`);
  }

  async getSpotifyNewReleases(params?: {
    market?: string;
    limit?: number;
    offset?: number;
    refresh?: boolean;
  }): Promise<{
    market: string;
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    cached?: boolean;
    fetchedAt?: number;
    items: Array<{
      id: string;
      spotifyId: string;
      title: string;
      albumType: string;
      editionType: string;
      releaseDate?: string | null;
      totalTracks: number;
      artists: Array<{ id?: string; name?: string }>;
      images: Array<{ url?: string }>;
    }>;
  }> {
    const qs = new URLSearchParams({
      market: params?.market ?? 'IN',
      limit: String(params?.limit ?? 20),
      offset: String(params?.offset ?? 0),
      refresh: String(Boolean(params?.refresh)),
    });
    return this.requestJson(`/spotify/new-releases?${qs.toString()}`);
  }

  async getSpotifyFollowedReleases(market = 'IN'): Promise<{
    market: string;
    items: Array<{
      id: string;
      spotifyId: string;
      title: string;
      albumType: string;
      editionType: string;
      releaseDate?: string | null;
      artistName?: string | null;
      images: Array<{ url?: string }>;
    }>;
  }> {
    return this.requestJson(`/spotify/followed-releases?market=${encodeURIComponent(market)}`);
  }

  // YouTube Data API v3
  async getYouTubeStatus(): Promise<{
    apiKeyConfigured: boolean;
    quotaBlockedUntil?: number | null;
    lastRefreshAt?: number | null;
  }> {
    return this.requestJson('/youtube/status');
  }

  async searchYouTubeMusic(params: {
    q: string;
    regionCode?: string;
    limit?: number;
    pageToken?: string | null;
  }): Promise<{
    query: string;
    regionCode: string;
    nextPageToken?: string | null;
    tracks: Track[];
  }> {
    const qs = new URLSearchParams({
      q: params.q,
      region_code: params.regionCode ?? 'IN',
      limit: String(params.limit ?? 20),
    });
    if (params.pageToken) qs.set('page_token', params.pageToken);
    return this.requestJson(`/youtube/search?${qs.toString()}`);
  }

  async getYouTubeNewReleases(params?: {
    regionCode?: string;
    language?: string;
    limit?: number;
  }): Promise<{
    query: string;
    regionCode: string;
    nextPageToken?: string | null;
    tracks: Track[];
  }> {
    const qs = new URLSearchParams({
      region_code: params?.regionCode ?? 'IN',
      language: params?.language ?? 'Tamil',
      limit: String(params?.limit ?? 15),
    });
    return this.requestJson(`/youtube/new-releases?${qs.toString()}`);
  }

  async importYouTubeUrl(url: string): Promise<{
    kind: 'video' | 'playlist';
    track: Track;
    playlistId?: string | null;
  }> {
    return this.requestJson('/youtube/import', {
      method: 'POST',
      body: JSON.stringify({ url }),
    });
  }

  async getYouTubeChannelFeed(
    channelId: string,
    limit = 10,
  ): Promise<{ channelId: string; tracks: Track[] }> {
    return this.requestJson(
      `/youtube/channel-feed?channel_id=${encodeURIComponent(channelId)}&limit=${limit}`,
    );
  }
}
