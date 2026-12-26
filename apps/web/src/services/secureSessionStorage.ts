export interface SessionMetadata {
  userId: string;
  displayName: string;
  email: string;
  artworkUrl?: string | null;
  authProvider: string;
  expiresAt: string;
}

const SESSION_META_KEY = 'relax.sessionMeta.v1';
const TAB_TOKEN_KEY = 'relax.tabAccessToken.v1';
const NATIVE_TOKEN_KEY = 'relax.nativeSessionToken.v1';

interface CapacitorPreferencesPlugin {
  get: (opts: { key: string }) => Promise<{ value: string | null }>;
  set: (opts: { key: string; value: string }) => Promise<void>;
  remove: (opts: { key: string }) => Promise<void>;
}

function getNativePreferences(): CapacitorPreferencesPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { Preferences?: CapacitorPreferencesPlugin };
    };
  }).Capacitor;
  if (cap?.isNativePlatform?.() && cap.Plugins?.Preferences) {
    return cap.Plugins.Preferences;
  }
  return null;
}

export const secureSessionStorage = {
  saveMetadata(meta: SessionMetadata): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_META_KEY, JSON.stringify(meta));
    }
  },

  loadMetadata(): SessionMetadata | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(SESSION_META_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as SessionMetadata;
    } catch {
      return null;
    }
  },

  async saveAccessToken(token: string | null): Promise<void> {
    if (typeof sessionStorage !== 'undefined') {
      if (token) {
        sessionStorage.setItem(TAB_TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(TAB_TOKEN_KEY);
      }
    }
    const prefs = getNativePreferences();
    if (prefs) {
      if (token) {
        await prefs.set({ key: NATIVE_TOKEN_KEY, value: token });
      } else {
        await prefs.remove({ key: NATIVE_TOKEN_KEY });
      }
    }
  },

  async loadAccessToken(): Promise<string | null> {
    const prefs = getNativePreferences();
    if (prefs) {
      try {
        const res = await prefs.get({ key: NATIVE_TOKEN_KEY });
        if (res.value) return res.value;
      } catch {
        // ignore native read failure
      }
    }
    if (typeof sessionStorage !== 'undefined') {
      return sessionStorage.getItem(TAB_TOKEN_KEY);
    }
    return null;
  },

  async clearAll(): Promise<void> {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SESSION_META_KEY);
    }
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(TAB_TOKEN_KEY);
    }
    const prefs = getNativePreferences();
    if (prefs) {
      try {
        await prefs.remove({ key: NATIVE_TOKEN_KEY });
      } catch {
        // ignore
      }
    }
  },
};
