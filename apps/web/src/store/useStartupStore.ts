import { create } from 'zustand';
import { useAuthStore, getOrCreateGuestId } from './useAuthStore';
import { useAppShellStore } from './useAppShellStore';
import { useRecommendationStore } from './useRecommendationStore';

export type StartupState =
  | 'INITIALIZING'
  | 'RESTORING_SESSION'
  | 'AUTHENTICATION_REQUIRED'
  | 'LOADING_PROFILE'
  | 'ONBOARDING_REQUIRED'
  | 'LOADING_PREFERENCES'
  | 'PREPARING_HOME'
  | 'READY'
  | 'RECOVERY_REQUIRED';

const GUEST_CHOSEN_KEY = 'relax.guestSessionChosen.v1';

function isTestMode(): boolean {
  return import.meta.env.MODE === 'test';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function hasChosenGuestSession(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return localStorage.getItem(GUEST_CHOSEN_KEY) === 'true';
}

export function markGuestSessionChosen(): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(GUEST_CHOSEN_KEY, 'true');
  }
}

interface StartupStore {
  state: StartupState;
  error: string | null;
  initialized: boolean;
  splashVisible: boolean;

  runStartup: (opts?: { skipSplashDelay?: boolean }) => Promise<void>;
  enterAsGuest: () => Promise<void>;
  onAuthSuccess: () => Promise<void>;
  completeOnboardingTransition: () => Promise<void>;
  retryStartup: () => Promise<void>;
  setState: (state: StartupState) => void;
}

let activeRunPromise: Promise<void> | null = null;

export const useStartupStore = create<StartupStore>((set, get) => ({
  state: isTestMode() ? 'READY' : 'INITIALIZING',
  error: null,
  initialized: isTestMode(),
  splashVisible: !isTestMode(),

  setState: (state) => set({ state }),

  runStartup: async (opts) => {
    if (activeRunPromise) return activeRunPromise;
    activeRunPromise = (async () => {
      try {
        set({ state: 'RESTORING_SESSION', error: null, splashVisible: true });

        const splashDelayMs =
          opts?.skipSplashDelay || prefersReducedMotion() ? 0 : 850;
        const splashTimer = new Promise<void>((resolve) =>
          window.setTimeout(resolve, splashDelayMs),
        );

        await Promise.all([useAuthStore.getState().restoreSession(), splashTimer]);

        const authState = useAuthStore.getState();
        const hadAuthenticatedUser =
          typeof localStorage !== 'undefined' &&
          Boolean(localStorage.getItem('relax.lastAuthUserId.v1'));
        if (authState.status !== 'authenticated' && (hadAuthenticatedUser || authState.authState === 'SESSION_EXPIRED' || !hasChosenGuestSession())) {
          set({ state: 'AUTHENTICATION_REQUIRED', initialized: true, splashVisible: false });
          return;
        }
        if (authState.status !== 'authenticated') {
          useAuthStore.getState().setGuestMode();
        }

        await get().onAuthSuccess();
      } catch (err) {
        set({
          state: 'RECOVERY_REQUIRED',
          error: err instanceof Error ? err.message : 'Startup initialization failed.',
          splashVisible: false,
        });
      } finally {
        activeRunPromise = null;
      }
    })();
    return activeRunPromise;
  },

  enterAsGuest: async () => {
    markGuestSessionChosen();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('relax.lastAuthUserId.v1');
    }
    const guestId = getOrCreateGuestId();
    useAuthStore.getState().setGuestMode();
    useAppShellStore.getState().setActiveProfileId(guestId);
    await get().onAuthSuccess();
  },

  onAuthSuccess: async () => {
    try {
      set({ state: 'LOADING_PROFILE', error: null, splashVisible: false });
      const authState = useAuthStore.getState();
      const profileId =
        authState.status === 'authenticated' && authState.user
          ? authState.user.userId
          : getOrCreateGuestId();

      useAppShellStore.getState().setActiveProfileId(profileId);
      set({ state: 'LOADING_PREFERENCES' });
      await useRecommendationStore.getState().loadForProfile(
        profileId,
        authState.status === 'authenticated',
      );

      const rec = useRecommendationStore.getState();
      if (!rec.onboardingCompleted) {
        set({ state: 'ONBOARDING_REQUIRED', initialized: true });
        return;
      }

      set({ state: 'PREPARING_HOME' });
      if (rec.preferredLanguages.length > 0 || rec.favoriteArtists.length > 0) {
        void rec.fetchPersonalizedForPreferences();
      }
      set({ state: 'READY', initialized: true });
    } catch {
      set({
        state: 'RECOVERY_REQUIRED',
        splashVisible: false,
        error: 'Could not open your profile. Retry to reload your session.',
      });
    }
  },

  completeOnboardingTransition: async () => {
    set({ state: 'PREPARING_HOME', error: null });
    try {
      await useRecommendationStore.getState().fetchPersonalizedForPreferences();
    } catch {
      // Preserve completed preferences even if online catalogue fails
    }
    set({ state: 'READY', initialized: true });
  },

  retryStartup: async () => {
    await get().runStartup({ skipSplashDelay: true });
  },
}));
