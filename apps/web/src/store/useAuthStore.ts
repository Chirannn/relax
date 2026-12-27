import { create } from 'zustand';
import type {
  AuthResponse,
  AuthSessionItem,
  PrivacySettings,
  UserDeviceItem,
  UserProfile,
} from '@relax/api-client';
import { streamingApiClient } from './useStreamingStore';
import { useAppShellStore } from './useAppShellStore';
import { useLibraryStore } from './useLibraryStore';
import { usePlayerShellStore } from './usePlayerShellStore';
import { useRecommendationStore } from './useRecommendationStore';
import { secureSessionStorage } from '../services/secureSessionStorage';
import {
  GuestMigrationService,
  type GuestMigrationSummary,
  type MigrationResult,
} from '../services/guestMigrationService';

const GUEST_ID_KEY = 'relax.guestProfileId.v1';

export function getOrCreateGuestId(): string {
  if (typeof localStorage === 'undefined') return 'guest';
  const existing = localStorage.getItem(GUEST_ID_KEY);
  if (existing) return existing;
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `guest_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
      : `guest_${Math.random().toString(36).slice(2, 12)}`;
  localStorage.setItem(GUEST_ID_KEY, generated);
  return generated;
}

export type AuthStatus = 'guest' | 'authenticated' | 'loading';

export type AuthLifecycleState =
  | 'INITIALIZING'
  | 'RESTORING_SESSION'
  | 'AUTHENTICATED'
  | 'GUEST'
  | 'REFRESHING_SESSION'
  | 'UNAUTHENTICATED'
  | 'SESSION_EXPIRED'
  | 'AUTHENTICATION_ERROR';

interface AuthState {
  status: AuthStatus;
  authState: AuthLifecycleState;
  offlineSessionPreserved: boolean;
  user: UserProfile | null;
  guestId: string;
  pendingGuestConversionId: string | null;
  googleConfigured: boolean;
  googleClientId: string | null;
  googleConfigLoading: boolean;
  pendingGuestMigration: boolean;
  guestMigrationSummary: GuestMigrationSummary | null;
  migrationBusy: boolean;
  migrationError: string | null;
  lastMigrationResult: MigrationResult | null;
  privacy: PrivacySettings | null;
  sessions: AuthSessionItem[];
  devices: UserDeviceItem[];
  emailDeliveryConfigured: boolean;
  error: string | null;
  busy: boolean;
  restoreSession: () => Promise<void>;
  setGuestMode: () => void;
  beginGuestConversion: (guestId?: string) => void;
  executeGuestMigration: (opts?: { mergeWithExisting?: boolean; preferGuestPlayback?: boolean }) => Promise<MigrationResult>;
  retryGuestMigration: () => Promise<MigrationResult>;
  checkGoogleConfig: () => Promise<void>;
  register: (payload: {
    displayName: string;
    email: string;
    password: string;
    passwordConfirm: string;
    acceptTerms: boolean;
  }) => Promise<AuthResponse>;
  login: (payload: {
    email: string;
    password: string;
    rememberMe?: boolean;
  }) => Promise<AuthResponse>;
  loginWithGoogle: (idToken: string, rememberMe?: boolean, deferPreferences?: boolean) => Promise<AuthResponse>;
  dismissGuestMigration: () => void;
  logout: () => Promise<void>;
  updateProfile: (payload: {
    displayName?: string;
    username?: string | null;
    bio?: string | null;
    preferredLanguage?: string | null;
    preferredRegion?: string | null;
    visibility?: 'private' | 'public';
  }) => Promise<UserProfile>;
  loadPrivacy: () => Promise<void>;
  updatePrivacy: (payload: PrivacySettings) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  loadSessions: () => Promise<void>;
  revokeSessions: (payload: { sessionId?: string; revokeAll?: boolean }) => Promise<void>;
  loadDevices: () => Promise<void>;
  removeDevice: (deviceId: string) => Promise<void>;
  exportUserData: () => Promise<Record<string, unknown>>;
  deleteAccount: (password: string, confirm: boolean) => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  let sessionEpoch = 0;
  let restoreInFlight: Promise<void> | null = null;

  const isAuthHttpError = (err: unknown): boolean => {
    if (!err || typeof err !== 'object') return false;
    const status = (err as { status?: number }).status;
    if (status === 401 || status === 403) return true;
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    return msg.includes('401') || msg.includes('unauthorized') || msg.includes('expired') || msg.includes('revoked');
  };

  const finalizeAuthenticatedSession = async (
    user: UserProfile,
    res: AuthResponse,
    opts: { isNewAccount?: boolean; deferPreferences?: boolean } = {},
  ) => {
    const previousGuestId = get().pendingGuestConversionId || get().guestId || getOrCreateGuestId();
    const wasActiveGuest = get().authState === 'GUEST' || Boolean(get().pendingGuestConversionId);
    const guestSummary = wasActiveGuest
      ? GuestMigrationService.inspectGuestData(previousGuestId)
      : null;

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('relax.lastAuthUserId.v1', user.userId);
      localStorage.removeItem('relax.guestSessionChosen.v1');
    }
    secureSessionStorage.saveMetadata({
      userId: user.userId,
      displayName: user.displayName,
      email: user.email,
      artworkUrl: user.artworkUrl,
      authProvider: user.authProvider ?? 'email',
      expiresAt: res.expiresAt,
    });
    await secureSessionStorage.saveAccessToken(res.accessToken);

    let pendingMigration = false;
    if (
      wasActiveGuest &&
      user.isVerified &&
      guestSummary &&
      guestSummary.hasAnyData &&
      !GuestMigrationService.isAlreadyMigrated(previousGuestId, user.userId) &&
      !GuestMigrationService.isDismissed(previousGuestId, user.userId)
    ) {
      if (opts.isNewAccount) {
        const result = await GuestMigrationService.executeMigration(previousGuestId, user.userId, {
          mergeWithExisting: true,
        });
        set({ lastMigrationResult: result });
        if (result.status === 'failed') {
          pendingMigration = true;
          set({ migrationError: result.error ?? 'Migration failed' });
        }
      } else {
        pendingMigration = true;
      }
    }

    useAppShellStore.getState().setActiveProfileId(user.userId);
    usePlayerShellStore.getState().restoreForProfile(user.userId);
    if (!opts.deferPreferences) {
      await useRecommendationStore.getState().loadForProfile(user.userId, true);
    }

    set({
      status: 'authenticated',
      authState: 'AUTHENTICATED',
      offlineSessionPreserved: false,
      user,
      pendingGuestConversionId: null,
      pendingGuestMigration: pendingMigration,
      guestMigrationSummary: pendingMigration ? guestSummary : null,
      emailDeliveryConfigured: res.emailDeliveryConfigured,
      busy: false,
      error: null,
    });
  };

  return {
  status: 'guest',
  authState: 'INITIALIZING',
  offlineSessionPreserved: false,
  user: null,
  guestId: getOrCreateGuestId(),
  pendingGuestConversionId: null,
  googleConfigured: false,
  googleClientId: null,
  googleConfigLoading: false,
  pendingGuestMigration: false,
  guestMigrationSummary: null,
  migrationBusy: false,
  migrationError: null,
  lastMigrationResult: null,
  privacy: null,
  sessions: [],
  devices: [],
  emailDeliveryConfigured: false,
  error: null,
  busy: false,

  clearError: () => set({ error: null }),
  dismissGuestMigration: () => {
    const user = get().user;
    const guestId = get().guestId || getOrCreateGuestId();
    if (user) {
      GuestMigrationService.markDismissed(guestId, user.userId);
    }
    set({ pendingGuestMigration: false, guestMigrationSummary: null, migrationError: null });
  },

  beginGuestConversion: (guestId) => {
    set({ pendingGuestConversionId: guestId || get().guestId || getOrCreateGuestId() });
  },

  setGuestMode: () => {
    const guestId = getOrCreateGuestId();
    useAppShellStore.getState().setActiveProfileId(guestId);
    set({
      status: 'guest',
      authState: 'GUEST',
      offlineSessionPreserved: false,
      user: null,
      guestId,
    });
  },

  executeGuestMigration: async (opts) => {
    const user = get().user;
    const guestId = get().guestId || getOrCreateGuestId();
    if (!user) {
      return {
        status: 'failed',
        migratedCounts: { playlists: 0, likedTracks: 0, languages: 0, artists: 0, genres: 0, searchHistory: 0 },
        error: 'No authenticated destination account.',
      };
    }
    set({ migrationBusy: true, migrationError: null });
    const result = await GuestMigrationService.executeMigration(guestId, user.userId, opts);
    set({
      migrationBusy: false,
      lastMigrationResult: result,
      pendingGuestMigration: result.status === 'failed',
      guestMigrationSummary: result.status === 'failed' ? get().guestMigrationSummary : null,
      migrationError: result.status === 'failed' ? (result.error ?? 'Migration failed') : null,
    });
    return result;
  },

  retryGuestMigration: async () => {
    return get().executeGuestMigration({ mergeWithExisting: true });
  },

  checkGoogleConfig: async () => {
    set({ googleConfigLoading: true });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await streamingApiClient.getGoogleAuthStatus();
        set({
          googleConfigured: Boolean(res.configured),
          googleClientId: res.clientId ?? null,
          googleConfigLoading: false,
        });
        return;
      } catch {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }
    set({ googleConfigured: false, googleClientId: null, googleConfigLoading: false });
  },

  restoreSession: async () => {
    if (restoreInFlight) return restoreInFlight;
    const epoch = ++sessionEpoch;
    set({ status: 'loading', authState: 'RESTORING_SESSION', error: null });

    restoreInFlight = (async () => {
      try {
        const storedToken = await secureSessionStorage.loadAccessToken();
        if (storedToken && !streamingApiClient.getAccessToken()) {
          streamingApiClient.setAccessToken(storedToken);
        }

        let user: UserProfile;
        try {
          // Restore owns the refresh attempt. Avoid a second automatic rotation here.
          user = await streamingApiClient.getMe(true);
        } catch (firstErr) {
          if (isAuthHttpError(firstErr) &&
              (firstErr as { status?: number }).status !== 403) {
            if (epoch !== sessionEpoch) return;
            // A stale bearer takes precedence over the persistent HttpOnly cookie.
            // Retry once using the cookie alone. The server still validates the session.
            streamingApiClient.setAccessToken(null);
            set({ authState: 'REFRESHING_SESSION' });
            const refreshed = await streamingApiClient.refreshSession();
            if (epoch !== sessionEpoch) return;
            streamingApiClient.setAccessToken(refreshed.accessToken);
            await secureSessionStorage.saveAccessToken(refreshed.accessToken);
            user = await streamingApiClient.getMe(true);
            if (epoch !== sessionEpoch) return;
            secureSessionStorage.saveMetadata({
              userId: user.userId,
              displayName: user.displayName,
              email: user.email,
              artworkUrl: user.artworkUrl,
              authProvider: user.authProvider ?? 'email',
              expiresAt: refreshed.expiresAt,
            });
          } else {
            throw firstErr;
          }
        }

        if (epoch !== sessionEpoch) return;
        useAppShellStore.getState().setActiveProfileId(user.userId);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('relax.lastAuthUserId.v1', user.userId);
        }
        secureSessionStorage.saveMetadata({
          userId: user.userId,
          displayName: user.displayName,
          email: user.email,
          artworkUrl: user.artworkUrl,
          authProvider: user.authProvider ?? 'email',
          expiresAt: secureSessionStorage.loadMetadata()?.expiresAt ?? new Date(Date.now() + 86400_000).toISOString(),
        });
        set({
          status: 'authenticated',
          authState: 'AUTHENTICATED',
          offlineSessionPreserved: false,
          user,
        });
      } catch (err) {
        if (epoch !== sessionEpoch) return;
        const meta = secureSessionStorage.loadMetadata();
        const isOfflineError = !isAuthHttpError(err);

        // Preserve offline authenticated session if we have non-expired cached metadata
        // and the failure was a temporary network disconnection rather than 401/403
        if (isOfflineError && meta && new Date(meta.expiresAt).getTime() > Date.now()) {
          useAppShellStore.getState().setActiveProfileId(meta.userId);
          set({
            status: 'authenticated',
            authState: 'AUTHENTICATED',
            offlineSessionPreserved: true,
            user: {
              userId: meta.userId,
              email: meta.email,
              isVerified: true,
              displayName: meta.displayName,
              artworkUrl: meta.artworkUrl,
              visibility: 'private',
              authProvider: meta.authProvider,
            },
          });
          return;
        }

        if (isOfflineError && (meta || streamingApiClient.getAccessToken() ||
            (typeof localStorage !== 'undefined' && localStorage.getItem('relax.lastAuthUserId.v1')))) {
          throw new Error('Could not verify your session. Check your connection and retry.');
        }
        streamingApiClient.setAccessToken(null);
        await secureSessionStorage.clearAll();
        const hadLastAuth =
          typeof localStorage !== 'undefined' && Boolean(localStorage.getItem('relax.lastAuthUserId.v1'));
        const guestId = getOrCreateGuestId();
        useAppShellStore.getState().setActiveProfileId(guestId);
        set({
          status: 'guest',
          authState: hadLastAuth ? 'SESSION_EXPIRED' : 'UNAUTHENTICATED',
          offlineSessionPreserved: false,
          user: null,
          guestId,
          privacy: null,
          sessions: [],
          devices: [],
        });
      } finally {
        restoreInFlight = null;
      }
    })();

    return restoreInFlight;
  },

  register: async (payload) => {
    set({ busy: true, error: null });
    try {
      const res = await streamingApiClient.register({
        ...payload,
        deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        platform: 'web',
      });
      const user = await streamingApiClient.getMe();
      await finalizeAuthenticatedSession(user, res, { isNewAccount: true });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      set({ busy: false, error: message, authState: 'AUTHENTICATION_ERROR' });
      throw err;
    }
  },

  login: async (payload) => {
    set({ busy: true, error: null });
    try {
      const res = await streamingApiClient.login({
        ...payload,
        deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        platform: 'web',
      });
      const user = await streamingApiClient.getMe();
      await finalizeAuthenticatedSession(user, res, { isNewAccount: false });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      set({ busy: false, error: message, authState: 'AUTHENTICATION_ERROR' });
      throw err;
    }
  },

  loginWithGoogle: async (idToken, rememberMe = true, deferPreferences = false) => {
    set({ busy: true, error: null });
    try {
      const res = await streamingApiClient.loginWithGoogle({
        idToken,
        rememberMe,
        deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        platform: 'web',
      });
      const user = await streamingApiClient.getMe();
      await finalizeAuthenticatedSession(user, res, { isNewAccount: false, deferPreferences });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In failed';
      set({ busy: false, error: message, authState: 'AUTHENTICATION_ERROR' });
      throw err;
    }
  },

  logout: async () => {
    sessionEpoch++;
    set({ busy: true, error: null });
    try {
      await streamingApiClient.logout();
    } catch {
      // Clear local session state even if network is offline
    } finally {
      streamingApiClient.setAccessToken(null);
      await secureSessionStorage.clearAll();
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('relax.lastAuthUserId.v1');
      }
      useLibraryStore.setState({
        playlists: [],
        likedTracks: [],
        savedAlbums: [],
        followedArtists: [],
      });
      const guestId = getOrCreateGuestId();
      useAppShellStore.getState().setActiveProfileId(guestId);
      usePlayerShellStore.getState().restoreForProfile(guestId);
      void useRecommendationStore.getState().loadForProfile(guestId, false);
      set({
        status: 'guest',
        authState: 'UNAUTHENTICATED',
        offlineSessionPreserved: false,
        user: null,
        guestId,
        pendingGuestMigration: false,
        guestMigrationSummary: null,
        migrationError: null,
        privacy: null,
        sessions: [],
        devices: [],
        busy: false,
      });
    }
  },

  updateProfile: async (payload) => {
    set({ busy: true, error: null });
    try {
      const updated = await streamingApiClient.updateProfile(payload);
      set({ user: updated, busy: false });
      return updated;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update profile';
      set({ busy: false, error: message });
      throw err;
    }
  },

  loadPrivacy: async () => {
    try {
      const privacy = await streamingApiClient.getPrivacy();
      set({ privacy });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load privacy settings' });
    }
  },

  updatePrivacy: async (payload) => {
    set({ busy: true, error: null });
    try {
      const privacy = await streamingApiClient.updatePrivacy(payload);
      set({ privacy, busy: false });
    } catch (err) {
      set({ busy: false, error: err instanceof Error ? err.message : 'Failed to update privacy settings' });
    }
  },

  changePassword: async (currentPassword, newPassword) => {
    set({ busy: true, error: null });
    try {
      await streamingApiClient.changePassword(currentPassword, newPassword);
      await get().loadSessions();
      set({ busy: false });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to change password';
      set({ busy: false, error: message });
      throw err;
    }
  },

  loadSessions: async () => {
    try {
      const sessions = await streamingApiClient.listSessions();
      set({ sessions: Array.isArray(sessions) ? sessions : [] });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load sessions' });
    }
  },

  revokeSessions: async (payload) => {
    set({ busy: true, error: null });
    try {
      await streamingApiClient.revokeSessions(payload);
      await get().loadSessions();
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: err instanceof Error ? err.message : 'Failed to revoke sessions' });
    }
  },

  loadDevices: async () => {
    try {
      const devices = await streamingApiClient.listDevices();
      set({ devices: Array.isArray(devices) ? devices : [] });
    } catch (err) {
      set({ error: err instanceof Error ? err.message : 'Failed to load devices' });
    }
  },

  removeDevice: async (deviceId) => {
    set({ busy: true, error: null });
    try {
      await streamingApiClient.removeDevice(deviceId);
      set((state) => ({
        devices: state.devices.filter((d) => d.id !== deviceId),
        busy: false,
      }));
    } catch (err) {
      set({ busy: false, error: err instanceof Error ? err.message : 'Failed to remove device' });
    }
  },

  exportUserData: async () => {
    return streamingApiClient.exportUserData();
  },

  deleteAccount: async (password, confirm) => {
    set({ busy: true, error: null });
    try {
      await streamingApiClient.deleteAccount(password, confirm);
      streamingApiClient.setAccessToken(null);
      set({
        status: 'guest',
        user: null,
        privacy: null,
        sessions: [],
        devices: [],
        busy: false,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete account';
      set({ busy: false, error: message });
      throw err;
    }
  },
  };
});
