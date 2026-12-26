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
import { usePlayerShellStore } from './usePlayerShellStore';
import { useRecommendationStore } from './useRecommendationStore';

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

interface AuthState {
  status: AuthStatus;
  user: UserProfile | null;
  guestId: string;
  googleConfigured: boolean;
  googleClientId: string | null;
  pendingGuestMigration: boolean;
  privacy: PrivacySettings | null;
  sessions: AuthSessionItem[];
  devices: UserDeviceItem[];
  emailDeliveryConfigured: boolean;
  error: string | null;
  busy: boolean;
  restoreSession: () => Promise<void>;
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
  loginWithGoogle: (idToken: string, rememberMe?: boolean) => Promise<AuthResponse>;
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
  return {
  status: 'guest',
  user: null,
  guestId: getOrCreateGuestId(),
  googleConfigured: false,
  googleClientId: null,
  pendingGuestMigration: false,
  privacy: null,
  sessions: [],
  devices: [],
  emailDeliveryConfigured: false,
  error: null,
  busy: false,

  clearError: () => set({ error: null }),
  dismissGuestMigration: () => set({ pendingGuestMigration: false }),

  checkGoogleConfig: async () => {
    try {
      const res = await streamingApiClient.getGoogleAuthStatus();
      set({ googleConfigured: Boolean(res.configured), googleClientId: res.clientId ?? null });
    } catch {
      set({ googleConfigured: false, googleClientId: null });
    }
  },

  restoreSession: async () => {
    const epoch = ++sessionEpoch;
    set({ status: 'loading', error: null });
    try {
      const user = await streamingApiClient.getMe();
      if (epoch !== sessionEpoch) return;
      useAppShellStore.getState().setActiveProfileId(user.userId);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('relax.lastAuthUserId.v1', user.userId);
      }
      set({ status: 'authenticated', user });
    } catch {
      if (epoch !== sessionEpoch) return;
      streamingApiClient.setAccessToken(null);
      const guestId = getOrCreateGuestId();
      useAppShellStore.getState().setActiveProfileId(guestId);
      set({ status: 'guest', user: null, guestId, privacy: null, sessions: [], devices: [] });
    }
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
      set({
        status: 'authenticated',
        user,
        emailDeliveryConfigured: res.emailDeliveryConfigured,
        busy: false,
      });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      set({ busy: false, error: message });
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
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('relax.lastAuthUserId.v1', user.userId);
      }
      useAppShellStore.getState().setActiveProfileId(user.userId);
      usePlayerShellStore.getState().restoreForProfile(user.userId);
      await useRecommendationStore.getState().loadForProfile(user.userId, true);
      await useRecommendationStore.getState().loadForProfile(user.userId, true);
      set({
        status: 'authenticated',
        user,
        emailDeliveryConfigured: res.emailDeliveryConfigured,
        busy: false,
      });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      set({ busy: false, error: message });
      throw err;
    }
  },

  loginWithGoogle: async (idToken, rememberMe = true) => {
    set({ busy: true, error: null });
    try {
      const res = await streamingApiClient.loginWithGoogle({
        idToken,
        rememberMe,
        deviceName: typeof navigator !== 'undefined' ? navigator.platform || 'Web Browser' : 'Web Browser',
        platform: 'web',
      });
      const user = await streamingApiClient.getMe();
      const hadGuestData =
        typeof localStorage !== 'undefined' &&
        Boolean(localStorage.getItem('relax.recommendation.profile.v1') || localStorage.getItem('relax.preferences.v2'));
      useAppShellStore.getState().setActiveProfileId(user.userId);
      usePlayerShellStore.getState().restoreForProfile(user.userId);
      await useRecommendationStore.getState().loadForProfile(user.userId, true);
      set({
        status: 'authenticated',
        user,
        pendingGuestMigration: hadGuestData,
        emailDeliveryConfigured: res.emailDeliveryConfigured,
        busy: false,
      });
      return res;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google Sign-In failed';
      set({ busy: false, error: message });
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
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('relax.lastAuthUserId.v1');
      }
      const guestId = getOrCreateGuestId();
      useAppShellStore.getState().setActiveProfileId(guestId);
      usePlayerShellStore.getState().restoreForProfile(guestId);
      void useRecommendationStore.getState().loadForProfile(guestId, false);
      set({
        status: 'guest',
        user: null,
        guestId,
        pendingGuestMigration: false,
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
      set({ sessions });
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
      set({ devices });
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
