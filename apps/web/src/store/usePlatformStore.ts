import { create } from 'zustand';
import {
  ApplicationLifecycleManager,
  AudioFocusManager,
  AudioRouteManager,
  CrashRecoveryManager,
  DeepLinkValidator,
  PermissionManager,
  PlatformCapabilityManager,
  PlatformDetectionService,
  PlatformEventBus,
} from '@relax/platform-core';
import type {
  AppLifecycleState,
  AudioFocusState,
  AudioRouteInfo,
  CrashRecoverySnapshot,
  DeepLinkRoute,
  NetworkInfo,
  PlatformCapabilities,
  PlatformEnvironment,
  PlatformEvent,
  PowerMode,
} from '@relax/shared-types';
import {
  playbackController,
  usePlayerShellStore,
} from './usePlayerShellStore';

const detector = new PlatformDetectionService();
const capabilityManager = new PlatformCapabilityManager();
const focusManager = new AudioFocusManager();
const routeManager = new AudioRouteManager();
const lifecycleManager = new ApplicationLifecycleManager();
const crashRecovery = new CrashRecoveryManager();
const deepLinkValidator = new DeepLinkValidator();
const permissionManager = new PermissionManager();
const eventBus = new PlatformEventBus();

const initialEnv = detector.detect();
const initialCaps = capabilityManager.getCapabilities(initialEnv);

interface PlatformStoreState {
  environment: PlatformEnvironment;
  capabilities: PlatformCapabilities;
  lifecycleState: AppLifecycleState;
  powerMode: PowerMode;
  audioFocus: AudioFocusState;
  audioRoutes: AudioRouteInfo[];
  pauseOnHeadphoneDisconnect: boolean;
  network: NetworkInfo;
  recoverySnapshot: CrashRecoverySnapshot | null;
  lastDeepLink: DeepLinkRoute | null;
  deepLinkError: string | null;
  events: PlatformEvent[];
  miniPlayerOpen: boolean;

  setPowerMode: (mode: PowerMode) => void;
  setPauseOnHeadphoneDisconnect: (enabled: boolean) => void;
  setLifecycleState: (state: AppLifecycleState) => void;
  handleAudioFocusChange: (nextState: AudioFocusState) => void;
  updateAudioRoutes: (routes: AudioRouteInfo[]) => void;
  validateDeepLink: (rawUrl: string) => DeepLinkRoute | null;
  saveRecoveryCheckpoint: () => void;
  setMiniPlayerOpen: (open: boolean) => void;
}

export const usePlatformStore = create<PlatformStoreState>((set, get) => ({
  environment: initialEnv,
  capabilities: initialCaps,
  lifecycleState: 'foreground',
  powerMode: lifecycleManager.getPowerMode(),
  audioFocus: focusManager.getState(),
  audioRoutes: routeManager.getRoutes(),
  pauseOnHeadphoneDisconnect: routeManager.getPauseOnHeadphoneDisconnect(),
  network: {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    connectionType: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'unknown',
    isMetered: false,
  },
  recoverySnapshot: crashRecovery.loadCheckpoint(),
  lastDeepLink: null,
  deepLinkError: null,
  events: [
    eventBus.emit('PLATFORM_INITIALIZED', {
      os: initialEnv.os,
      runtime: initialEnv.runtime,
    }),
  ],
  miniPlayerOpen: false,

  setPowerMode: (mode) => {
    lifecycleManager.setPowerMode(mode);
    const ev = eventBus.emit('POWER_MODE_CHANGED', { mode });
    set({
      powerMode: mode,
      events: [ev, ...get().events].slice(0, 50),
    });
  },

  setPauseOnHeadphoneDisconnect: (enabled) => {
    routeManager.setPauseOnHeadphoneDisconnect(enabled);
    set({ pauseOnHeadphoneDisconnect: enabled });
  },

  setLifecycleState: (state) => {
    lifecycleManager.setState(state);
    const eventType =
      state === 'foreground'
        ? 'APPLICATION_FOREGROUNDED'
        : state === 'background'
          ? 'APPLICATION_BACKGROUNDED'
          : state === 'suspended'
            ? 'APPLICATION_SUSPENDED'
            : 'APPLICATION_RESUMED';
    const ev = eventBus.emit(eventType, { state });
    if (state === 'background' || state === 'suspended' || state === 'closing') {
      get().saveRecoveryCheckpoint();
    }
    set({
      lifecycleState: state,
      events: [ev, ...get().events].slice(0, 50),
    });
  },

  handleAudioFocusChange: (nextState) => {
    const player = playbackController.getState();
    const decision = focusManager.handleFocusChange(
      nextState,
      player.status === 'playing',
    );
    if (decision.shouldPause) {
      playbackController.engine.pause();
    } else if (decision.shouldResumeOnRegain) {
      void playbackController.engine.play();
    }
    const ev = eventBus.emit(
      nextState === 'gained' ? 'AUDIO_FOCUS_GAINED' : 'AUDIO_FOCUS_LOST',
      { nextState, shouldPause: decision.shouldPause },
    );
    set({
      audioFocus: nextState,
      events: [ev, ...get().events].slice(0, 50),
    });
  },

  updateAudioRoutes: (routes) => {
    const result = routeManager.updateRoutes(routes);
    if (result.shouldPausePlayback && playbackController.getState().status === 'playing') {
      playbackController.engine.pause();
    }
    const ev = eventBus.emit(
      result.shouldPausePlayback ? 'HEADPHONES_DISCONNECTED' : 'AUDIO_ROUTE_CHANGED',
      { activeRoute: result.activeRoute.label },
    );
    set({
      audioRoutes: routeManager.getRoutes(),
      events: [ev, ...get().events].slice(0, 50),
    });
  },

  validateDeepLink: (rawUrl) => {
    const parsed = deepLinkValidator.parse(rawUrl);
    if (!parsed) {
      set({
        deepLinkError: 'Rejected invalid or unsafe deep link.',
      });
      return null;
    }
    const ev = eventBus.emit('DEEP_LINK_RECEIVED', {
      kind: parsed.kind,
      id: parsed.id,
    });
    set({
      lastDeepLink: parsed,
      deepLinkError: null,
      events: [ev, ...get().events].slice(0, 50),
    });
    return parsed;
  },

  saveRecoveryCheckpoint: () => {
    const player = playbackController.getState();
    const snapshot: CrashRecoverySnapshot = {
      savedAt: Date.now(),
      trackId: player.currentTrack?.id ?? null,
      positionMs: player.positionMs,
      wasPlaying: player.status === 'playing',
      queueLength: usePlayerShellStore.getState().queue.length,
      pendingSyncCount: 0,
      cleanShutdown: false,
    };
    crashRecovery.saveCheckpoint(snapshot);
    set({ recoverySnapshot: snapshot });
  },

  setMiniPlayerOpen: (open) => set({ miniPlayerOpen: open }),
}));

export { permissionManager };
