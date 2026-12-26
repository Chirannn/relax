import { create } from 'zustand';
import type {
  AuthResponse,
  AuthSessionItem,
  PrivacySettings,
  UserDeviceItem,
  UserProfile,
} from '@relax/api-client';
import { streamingApiClient } from './useStreamingStore';

export type AuthStatus = 'guest' | 'authenticated' | 'loading';

interface AuthState {
  status: AuthStatus;
  user: UserProfile | null;
  privacy: PrivacySettings | null;
  sessions: AuthSessionItem[];
  devices: UserDeviceItem[];
  emailDeliveryConfigured: boolean;
  error: string | null;
  busy: boolean;
  restoreSession: () => Promise<void>;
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

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'guest',
  user: null,
  privacy: null,
  sessions: [],
  devices: [],
  emailDeliveryConfigured: false,
  error: null,
  busy: false,

  clearError: () => set({ error: null }),

  restoreSession: async () => {
    set({ status: 'loading', error: null });
    try {
      const user = await streamingApiClient.getMe();
      set({ status: 'authenticated', user });
    } catch {
      streamingApiClient.setAccessToken(null);
      set({ status: 'guest', user: null, privacy: null, sessions: [], devices: [] });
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

  logout: async () => {
    set({ busy: true, error: null });
    try {
      await streamingApiClient.logout();
    } catch {
      // Clear local session state even if network is offline
    } finally {
      streamingApiClient.setAccessToken(null);
      set({
        status: 'guest',
        user: null,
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
}));
