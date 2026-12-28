import { isRelaxMusicSource } from '../services/languageClassifier';
import { create } from 'zustand';
import { Html5AudioAdapter } from '@relax/audio-engine';
import { PlaybackController } from '@relax/player-core';
import type {
  PlaybackError,
  PlaybackStatus,
  QueueEntry,
  RepeatMode,
  Track,
} from '@relax/shared-types';
import { youtubePlayerBridge } from '../services/youtubePlayerBridge';
import {
  getNativeAudioPlugin,
  getNativeSessionState,
  isNativeMobileRuntime,
  pauseNativeBridge,
  playQueueWithNativeBridge,
  playWithNativeBridge,
  resumeNativeBridge,
  seekNativeBridge,
  setNativeRepeatMode,
  setNativeShuffleMode,
  setNativeVolume,
  stopNativeBridge,
  subscribeNativePlaybackEvents,
} from '../services/nativeAudioBridge';
import { recordPlaybackDiagnostic } from '../services/playbackDiagnostics';
import { getSourceCapabilities } from '../services/sourceCapabilities';

const SNAPSHOT_KEY_PREFIX = 'relax.playback.snapshot.v2.';
const SESSION_ID = `pb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

interface PersistedPlaybackSnapshot {
  track: Track | null;
  queue: Track[];
  queueIndex: number;
  positionMs: number;
  durationMs: number;
  status: PlaybackStatus;
  shuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  isMuted: boolean;
  playbackSpeed: number;
  sessionId: string;
  updatedAt: number;
  profileId: string;
}

function getActiveProfileKey(): string {
  if (typeof localStorage === 'undefined') return 'guest';
  return localStorage.getItem('relax.activeProfileId.v1') || 'guest';
}

function loadPlaybackSnapshot(profileId = getActiveProfileKey()): PersistedPlaybackSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_KEY_PREFIX}${profileId}`);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedPlaybackSnapshot;
  } catch {
    return null;
  }
}

function savePlaybackSnapshot(snapshot: PersistedPlaybackSnapshot): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${SNAPSHOT_KEY_PREFIX}${snapshot.profileId}`, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

function isYouTubeTrack(track: Track | null | undefined): boolean {
  return Boolean(track && (track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe'));
}

function shouldUseNativeAudio(track: Track | null | undefined): boolean {
  if (!isNativeMobileRuntime() || !track) return false;
  const caps = getSourceCapabilities(track);
  return caps.isPlayableInBackground && caps.isNativeMedia3Compatible;
}

const sharedAdapter = new Html5AudioAdapter();
export const playbackController = new PlaybackController(sharedAdapter);

export interface PlayerShellStore {
  status: PlaybackStatus;
  currentTrack: Track | null;
  currentQueueEntryId: string | null;
  queue: QueueEntry[];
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
  isFullPlayerOpen: boolean;
  isQueueOpen: boolean;
  statusNotice: string | null;
  hasRecoveredSession: boolean;
  playbackSpeed: number;
  activeEngine: 'idle' | 'native_media3' | 'html5_web' | 'youtube_iframe';
  lastRoutingReason: string | null;

  selectTrack: (track: Track) => void;
  playCollection: (tracks: Track[], startIndex?: number) => void;
  playShuffledMix: (tracks: Track[]) => void;
  enqueueTrack: (track: Track) => void;
  playNextTrack: (track: Track) => void;
  removeFromQueue: (queueEntryId: string) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  togglePlayPause: () => void;
  resumeRecoveredSession: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  seek: (positionMs: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  setFullPlayerOpen: (open: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  clearStatusNotice: () => void;
  persistSnapshotNow: () => void;
  restoreForProfile: (profileId: string) => void;
}

const initialState = playbackController.getState();
const initialSnapshot = loadPlaybackSnapshot();

let lastMixStartTrackId: string | null = null;

export function buildIntelligentMixQueue(
  tracks: Track[],
  currentTrackId: string | null,
  previousStartTrackId: string | null,
  requireBackgroundCapable = isNativeMobileRuntime(),
): Track[] {
  const seen = new Set<string>();
  const playable: Track[] = [];
  for (const t of tracks) {
    if (!t.isPlayable) continue;
    if (requireBackgroundCapable && !getSourceCapabilities(t).isPlayableInBackground) {
      continue;
    }
    const key = t.providerTrackId ? `${t.providerId ?? ''}:${t.providerTrackId}` : t.id;
    if (seen.has(t.id) || seen.has(key)) continue;
    seen.add(t.id);
    seen.add(key);
    playable.push(t);
  }
  if (playable.length <= 1) return playable;

  // Unbiased Fisher-Yates shuffle on a copy
  const shuffled = [...playable];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  // Avoid starting with the currently playing track or previous mix start track when alternatives exist
  const avoidSet = new Set<string>();
  if (currentTrackId) avoidSet.add(currentTrackId);
  if (previousStartTrackId) avoidSet.add(previousStartTrackId);

  if (avoidSet.has(shuffled[0].id)) {
    const altIndices: number[] = [];
    for (let i = 1; i < shuffled.length; i++) {
      if (!avoidSet.has(shuffled[i].id)) altIndices.push(i);
    }
    if (altIndices.length > 0) {
      const swapIdx = altIndices[Math.floor(Math.random() * altIndices.length)];
      [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
    } else if (previousStartTrackId && shuffled[0].id === previousStartTrackId && shuffled.length > 1) {
      const swapIdx = 1 + Math.floor(Math.random() * (shuffled.length - 1));
      [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
    }
  }

  // Lightly separate back-to-back identical primary artists when possible without dropping any track
  for (let i = 1; i < shuffled.length - 1; i++) {
    const prevArtist = shuffled[i - 1]?.artists[0]?.name.toLowerCase();
    const curArtist = shuffled[i]?.artists[0]?.name.toLowerCase();
    if (prevArtist && curArtist && prevArtist === curArtist) {
      for (let k = i + 1; k < shuffled.length; k++) {
        const candidateArtist = shuffled[k]?.artists[0]?.name.toLowerCase();
        if (candidateArtist !== prevArtist) {
          [shuffled[i], shuffled[k]] = [shuffled[k], shuffled[i]];
          break;
        }
      }
    }
  }

  return shuffled;
}

export const usePlayerShellStore = create<PlayerShellStore>((set, get) => {
  let lastSavedAt = 0;

  const persistSnapshotNow = () => {
    const state = get();
    if (!state) return;
    lastSavedAt = Date.now();
    savePlaybackSnapshot({
      track: state.currentTrack,
      queue: state.queue.map((q) => q.track),
      queueIndex: 0,
      positionMs: state.positionMs,
      durationMs: state.durationMs,
      status: state.isPlaying ? 'playing' : state.currentTrack ? 'paused' : 'idle',
      shuffle: state.shuffle,
      repeatMode: state.repeatMode,
      volume: state.volume,
      isMuted: state.isMuted,
      playbackSpeed: state.playbackSpeed,
      sessionId: SESSION_ID,
      updatedAt: lastSavedAt,
      profileId: getActiveProfileKey(),
    });
  };

  const maybePersistThrottled = () => {
    if (Date.now() - lastSavedAt >= 3000) {
      persistSnapshotNow();
    }
  };

  const syncWithNativeSession = async () => {
    if (!isNativeMobileRuntime()) return;
    const session = await getNativeSessionState();
    if (!session) return;
    if (session.hasActiveSession) {
      const state = get();
      const matchedInQueue =
        session.trackId && state.currentTrack?.id !== session.trackId
          ? playbackController.queue
              .getUpcoming()
              .find((q) => q.track.id === session.trackId)?.track ?? null
          : null;
      set({
        currentTrack: matchedInQueue ?? state.currentTrack,
        isPlaying: session.isPlaying,
        isBuffering: session.isBuffering,
        status: session.isBuffering ? 'buffering' : session.isPlaying ? 'playing' : 'paused',
        positionMs: session.positionMs,
        durationMs: session.durationMs > 0 ? session.durationMs : state.durationMs,
        hasRecoveredSession: false,
      });
      persistSnapshotNow();
    } else if (session.lastSavedTrackId && session.lastSavedPositionMs && session.lastSavedPositionMs > 0) {
      const state = get();
      if (state.currentTrack?.id === session.lastSavedTrackId && !state.isPlaying) {
        set({ positionMs: session.lastSavedPositionMs });
      }
    }
  };

  if (typeof window !== 'undefined') {
    const handleSave = () => persistSnapshotNow();
    window.addEventListener('pagehide', handleSave);
    window.addEventListener('beforeunload', handleSave);
    document.addEventListener('visibilitychange', () => {
      const active = get().currentTrack;
      if (document.visibilityState === 'hidden') {
        handleSave();
        if (active) {
          const engine = isYouTubeTrack(active)
            ? 'youtube_iframe'
            : shouldUseNativeAudio(active)
              ? 'native_media3'
              : 'html5_web';
          recordPlaybackDiagnostic({
            event: 'LIFECYCLE_HIDDEN',
            trackId: active.id,
            providerId: active.providerId,
            audioFormat: active.audioFormat,
            engine,
            nativePluginAvailable: isNativeMobileRuntime(),
            reason:
              isYouTubeTrack(active) && get().isPlaying
                ? 'YouTube embedded player requires foreground visibility'
                : undefined,
          });
          if (isYouTubeTrack(active) && get().isPlaying) {
            set({
              statusNotice: 'YouTube playback requires RELAX in the foreground. Position saved.',
            });
          }
        }
      } else if (document.visibilityState === 'visible') {
        if (active) {
          recordPlaybackDiagnostic({
            event: 'LIFECYCLE_VISIBLE',
            trackId: active.id,
            providerId: active.providerId,
            engine: isYouTubeTrack(active)
              ? 'youtube_iframe'
              : shouldUseNativeAudio(active)
                ? 'native_media3'
                : 'html5_web',
            nativePluginAvailable: isNativeMobileRuntime(),
          });
        }
        void syncWithNativeSession();
      }
    });
    if (isNativeMobileRuntime()) {
      subscribeNativePlaybackEvents({
        onPlaybackState: (ev) => {
          const state = get();
          if (!shouldUseNativeAudio(state.currentTrack)) return;
          set({
            isPlaying: ev.isPlaying,
            isBuffering: ev.isBuffering,
            status: ev.isBuffering ? 'buffering' : ev.isPlaying ? 'playing' : 'paused',
            positionMs: ev.positionMs,
            durationMs: ev.durationMs > 0 ? ev.durationMs : state.durationMs,
          });
          maybePersistThrottled();
        },
        onTrackChanged: (ev) => {
          const state = get();
          if (!shouldUseNativeAudio(state.currentTrack)) return;
          if (ev.trackId && ev.trackId !== state.currentTrack?.id) {
            const nextInQueue = playbackController.queue
              .getUpcoming()
              .find((q) => q.track.id === ev.trackId);
            if (nextInQueue) {
              set({
                currentTrack: nextInQueue.track,
                currentQueueEntryId: nextInQueue.queueEntryId,
                positionMs: 0,
                durationMs: ev.durationMs > 0 ? ev.durationMs : (nextInQueue.track.durationMs ?? 0),
              });
            }
          }
          persistSnapshotNow();
        },
        onTrackEnded: () => {
          const state = get();
          if (!shouldUseNativeAudio(state.currentTrack)) return;
          set({ isPlaying: false, status: 'paused' });
          persistSnapshotNow();
        },
      });

      window.setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
        const state = get();
        if (!state.isPlaying || !shouldUseNativeAudio(state.currentTrack)) return;
        void getNativeAudioPlugin()
          ?.getPosition()
          .then((pos) => {
            if (!shouldUseNativeAudio(get().currentTrack)) return;
            set((cur) => ({
              positionMs: pos.positionMs,
              durationMs: pos.durationMs > 0 ? pos.durationMs : cur.durationMs,
            }));
          })
          .catch(() => {});
      }, 1000);

      void syncWithNativeSession();
    }
    window.addEventListener('offline', () => {
      if (get().isPlaying && get().currentTrack?.sourceType === 'stream') {
        set({ statusNotice: 'Network offline — playback may pause until connection returns.' });
      }
    });
    window.addEventListener('online', () => {
      if (get().statusNotice?.includes('Network offline')) {
        set({ statusNotice: null });
      }
    });
  }

  playbackController.subscribe((pbState, upcomingQueue) => {
    const activeTrack = get()?.currentTrack;
    if (
      (isYouTubeTrack(activeTrack) || shouldUseNativeAudio(activeTrack)) &&
      pbState.currentTrack?.id !== activeTrack?.id
    ) {
      return;
    }
    set({
      status: pbState.status,
      currentTrack: pbState.currentTrack,
      currentQueueEntryId: pbState.currentQueueEntryId,
      queue: upcomingQueue,
      isPlaying: pbState.isPlaying,
      isBuffering: pbState.isBuffering,
      positionMs: pbState.positionMs,
      bufferedMs: pbState.bufferedMs,
      durationMs: pbState.durationMs,
      volume: pbState.volume,
      isMuted: pbState.isMuted,
      shuffle: pbState.shuffle,
      repeatMode: pbState.repeatMode,
      error: pbState.error,
      statusNotice: pbState.error ? pbState.error.message : null,
    });
    maybePersistThrottled();
  });

  youtubePlayerBridge.setCallbacks({
    onStateChange: (isPlaying, isBuffering) => {
      if (!isYouTubeTrack(get().currentTrack)) return;
      set({
        isPlaying,
        isBuffering,
        status: isBuffering ? 'buffering' : isPlaying ? 'playing' : 'paused',
      });
    },
    onProgress: (positionMs, durationMs) => {
      if (!isYouTubeTrack(get().currentTrack)) return;
      set((state) => ({
        positionMs,
        durationMs: durationMs > 0 ? durationMs : state.durationMs,
      }));
      maybePersistThrottled();
    },
    onEnded: () => {
      if (!isYouTubeTrack(get().currentTrack)) return;
      if (get().repeatMode === 'one') {
        youtubePlayerBridge.seekToMs(0);
        youtubePlayerBridge.play();
        set({ isPlaying: true, positionMs: 0 });
        return;
      }
      const nextEntry = playbackController.queue.advance(false);
      if (!nextEntry) {
        set({ isPlaying: false, status: 'paused', queue: playbackController.queue.getUpcoming() });
        return;
      }
      if (isYouTubeTrack(nextEntry.track)) {
        set({
          currentTrack: nextEntry.track,
          currentQueueEntryId: nextEntry.queueEntryId,
          queue: playbackController.queue.getUpcoming(),
          status: 'buffering',
          isPlaying: true,
          isBuffering: true,
          positionMs: 0,
          durationMs: nextEntry.track.durationMs ?? 0,
          error: null,
        });
        void youtubePlayerBridge.loadAndPlay(nextEntry.track, get().volume, get().isMuted);
      } else {
        youtubePlayerBridge.stop();
        void playbackController.playTrack(nextEntry.track);
      }
    },
    onError: (message) => {
      if (!isYouTubeTrack(get().currentTrack)) return;
      set({ isPlaying: false, isBuffering: false, statusNotice: message });
    },
  });

  const recoveredTrack = initialState.currentTrack ?? initialSnapshot?.track ?? null;
  if (!initialState.currentTrack && initialSnapshot?.track) {
    playbackController.queue.restore(initialSnapshot.track, initialSnapshot.queue ?? []);
    playbackController.setVolume(initialSnapshot.volume ?? 0.85);
    playbackController.setShuffle(Boolean(initialSnapshot.shuffle));
    playbackController.queue.setRepeatMode(initialSnapshot.repeatMode ?? 'off');
  }

  return {
    status: recoveredTrack ? 'paused' : initialState.status,
    currentTrack: recoveredTrack,
    currentQueueEntryId: initialState.currentQueueEntryId,
    queue: playbackController.queue.getUpcoming(),
    isPlaying: false,
    isBuffering: false,
    positionMs: initialState.currentTrack ? initialState.positionMs : (initialSnapshot?.positionMs ?? 0),
    bufferedMs: initialState.bufferedMs,
    durationMs: initialState.currentTrack
      ? initialState.durationMs
      : (initialSnapshot?.durationMs ?? recoveredTrack?.durationMs ?? 0),
    volume: initialSnapshot?.volume ?? initialState.volume,
    isMuted: initialSnapshot?.isMuted ?? initialState.isMuted,
    shuffle: initialSnapshot?.shuffle ?? initialState.shuffle,
    repeatMode: initialSnapshot?.repeatMode ?? initialState.repeatMode,
    error: initialState.error,
    isFullPlayerOpen: false,
    isQueueOpen: false,
    statusNotice: null,
    hasRecoveredSession: Boolean(recoveredTrack),
    playbackSpeed: initialSnapshot?.playbackSpeed ?? 1,
    activeEngine: 'idle',
    lastRoutingReason: null,

    selectTrack: (track) => {
      if (track.sourceType === 'stream' && !isRelaxMusicSource(track)) {
        set({ statusNotice: 'This saved source is unavailable. Search YouTube or choose a local file.' });
        return;
      }
      void import('./useRecommendationStore')
        .then((m) => m?.useRecommendationStore?.getState?.().recordTrackPlay(track))
        .catch(() => {});
      if (isYouTubeTrack(track)) {
        set({ isFullPlayerOpen: false });
        void stopNativeBridge();
        playbackController.engine.pause();
        recordPlaybackDiagnostic({
          event: 'PLAY_START',
          trackId: track.id,
          providerId: track.providerId,
          audioFormat: track.audioFormat,
          engine: 'youtube_iframe',
          nativePluginAvailable: isNativeMobileRuntime(),
          reason: 'Foreground-only YouTube embedded playback',
        });
        const entry = playbackController.queue.playSelected(track);
        set({
          currentTrack: track,
          currentQueueEntryId: entry.queueEntryId,
          queue: playbackController.queue.getUpcoming(),
          status: 'buffering',
          isPlaying: true,
          isBuffering: true,
          positionMs: 0,
          durationMs: track.durationMs ?? 0,
          error: null,
          statusNotice: null,
          activeEngine: 'youtube_iframe',
          lastRoutingReason: 'YouTube embedded iframe (foreground-only per provider policy)',
        });
        void youtubePlayerBridge.loadAndPlay(track, get().volume, get().isMuted);
        return;
      }
      youtubePlayerBridge.stop();
      if (shouldUseNativeAudio(track)) {
        playbackController.engine.pause();
        recordPlaybackDiagnostic({
          event: 'PLAY_START',
          trackId: track.id,
          providerId: track.providerId,
          audioFormat: track.audioFormat,
          engine: 'native_media3',
          nativePluginAvailable: true,
        });
        const entry = playbackController.queue.playSelected(track);
        set({
          currentTrack: track,
          currentQueueEntryId: entry.queueEntryId,
          queue: playbackController.queue.getUpcoming(),
          status: 'buffering',
          isPlaying: true,
          isBuffering: true,
          positionMs: 0,
          durationMs: track.durationMs ?? 0,
          error: null,
          statusNotice: null,
          activeEngine: 'native_media3',
          lastRoutingReason: null,
        });
        void playWithNativeBridge(track, 0).then((ok) => {
          if (!ok) {
            recordPlaybackDiagnostic({
              event: 'NATIVE_FAILED',
              trackId: track.id,
              providerId: track.providerId,
              audioFormat: track.audioFormat,
              engine: 'native_media3',
              nativePluginAvailable: true,
              reason: 'Native Media3 play() returned false; no silent HTML5 fallback',
            });
            set({
              isPlaying: false,
              isBuffering: false,
              status: 'error',
              activeEngine: 'idle',
              lastRoutingReason: 'Native Media3 failed to resolve or load stream URL',
              statusNotice: 'Native background playback failed to start for this track.',
            });
          }
        });
        return;
      }
      recordPlaybackDiagnostic({
        event: 'PLAY_START',
        trackId: track.id,
        providerId: track.providerId,
        audioFormat: track.audioFormat,
        engine: 'html5_web',
        nativePluginAvailable: isNativeMobileRuntime(),
      });
      set({
        activeEngine: 'html5_web',
        lastRoutingReason: isNativeMobileRuntime()
          ? 'Track missing native-eligible stream or sourceUri'
          : 'Web browser runtime',
      });
      void stopNativeBridge();
      void playbackController.playTrack(track);
    },

    playShuffledMix: (tracks) => {
      const state = get();
      const shuffled = buildIntelligentMixQueue(
        tracks.filter(isRelaxMusicSource), state.currentTrack?.id ?? null, lastMixStartTrackId, false,
      );
      if (!shuffled.length) {
        set({ statusNotice: 'No playable tracks for this source yet.' });
        return;
      }
      lastMixStartTrackId = shuffled[0].id;
      if (state.repeatMode === 'one') {
        playbackController.queue.setRepeatMode('off');
        if (isNativeMobileRuntime()) {
          void setNativeRepeatMode('off');
        }
      }
      get().playCollection(shuffled, 0);
    },

    playCollection: (tracks, startIndex = 0) => {
      const supported = (track: Track) => track.sourceType !== 'stream' || isRelaxMusicSource(track);
      if (tracks.some((track) => !supported(track))) {
        const requested = tracks[startIndex] ?? tracks[0];
        if (!requested || !supported(requested)) {
          set({ statusNotice: 'This saved source is unavailable. Choose YouTube or a local file.' });
          return;
        }
        tracks = tracks.filter(supported);
        startIndex = tracks.indexOf(requested);
      }
      const target = tracks[startIndex] ?? tracks[0];
      if (!target) return;
      void import('./useRecommendationStore')
        .then((m) => m?.useRecommendationStore?.getState?.().recordTrackPlay(target))
        .catch(() => {});
      if (isYouTubeTrack(target)) {
        set({ isFullPlayerOpen: false });
        void stopNativeBridge();
        playbackController.engine.pause();
        const entry = playbackController.queue.playCollection(tracks, startIndex);
        if (!entry) return;
        set({
          currentTrack: entry.track,
          currentQueueEntryId: entry.queueEntryId,
          queue: playbackController.queue.getUpcoming(),
          status: 'buffering',
          isPlaying: true,
          isBuffering: true,
          positionMs: 0,
          durationMs: entry.track.durationMs ?? 0,
          error: null,
          statusNotice: null,
          activeEngine: 'youtube_iframe',
          lastRoutingReason: 'YouTube embedded iframe (foreground-only per provider policy)',
        });
        void youtubePlayerBridge.loadAndPlay(entry.track, get().volume, get().isMuted);
        return;
      }
      youtubePlayerBridge.stop();
      if (shouldUseNativeAudio(target)) {
        playbackController.engine.pause();
        recordPlaybackDiagnostic({
          event: 'PLAY_START',
          trackId: target.id,
          providerId: target.providerId,
          audioFormat: target.audioFormat,
          engine: 'native_media3',
          nativePluginAvailable: true,
          reason: `Collection start (${tracks.length} tracks)`,
        });
        const entry = playbackController.queue.playCollection(tracks, startIndex);
        if (!entry) return;
        set({
          currentTrack: entry.track,
          currentQueueEntryId: entry.queueEntryId,
          queue: playbackController.queue.getUpcoming(),
          status: 'buffering',
          isPlaying: true,
          isBuffering: true,
          positionMs: 0,
          durationMs: entry.track.durationMs ?? 0,
          error: null,
          statusNotice: null,
          activeEngine: 'native_media3',
          lastRoutingReason: null,
        });
        void playQueueWithNativeBridge(tracks, startIndex, 0).then((ok) => {
          if (!ok) {
            recordPlaybackDiagnostic({
              event: 'NATIVE_FAILED',
              trackId: entry.track.id,
              providerId: entry.track.providerId,
              audioFormat: entry.track.audioFormat,
              engine: 'native_media3',
              nativePluginAvailable: true,
              reason: 'Native Media3 playQueue() returned false; no silent HTML5 fallback',
            });
            set({
              isPlaying: false,
              isBuffering: false,
              status: 'error',
              activeEngine: 'idle',
              lastRoutingReason: 'Native Media3 queue failed to resolve or start',
              statusNotice: 'Native background queue failed to start.',
            });
          }
        });
        return;
      }
      set({
        activeEngine: 'html5_web',
        lastRoutingReason: isNativeMobileRuntime()
          ? 'Collection track missing native-eligible stream or sourceUri'
          : 'Web browser runtime',
      });
      void stopNativeBridge();
      void playbackController.playCollection(tracks, startIndex);
    },

    enqueueTrack: (track) => {
      playbackController.enqueue(track);
    },

    playNextTrack: (track) => {
      playbackController.playNext(track);
    },

    removeFromQueue: (queueEntryId) => {
      playbackController.removeQueueEntry(queueEntryId);
    },

    moveQueueItem: (fromIndex, toIndex) => {
      playbackController.reorderQueue(fromIndex, toIndex);
    },

    clearQueue: () => {
      playbackController.clearQueue();
    },

    togglePlayPause: () => {
      const current = get().currentTrack;
      if (!current) {
        set({ statusNotice: 'Select a track from your library or a connected provider to play.' });
        return;
      }
      if (isYouTubeTrack(current)) {
        if (get().isPlaying) {
          youtubePlayerBridge.pause();
          set({ isPlaying: false, status: 'paused' });
          persistSnapshotNow();
        } else {
          set({ hasRecoveredSession: false });
          if (!youtubePlayerBridge.hasLoadedTrack(current.id)) {
            set({ isPlaying: true, isBuffering: true, status: 'buffering' });
            void youtubePlayerBridge.loadAndPlay(current, get().volume, get().isMuted, get().positionMs);
          } else {
            youtubePlayerBridge.play();
            set({ isPlaying: true, status: 'playing' });
          }
          persistSnapshotNow();
        }
        return;
      }
      if (shouldUseNativeAudio(current)) {
        if (get().isPlaying) {
          void pauseNativeBridge();
          set({ isPlaying: false, status: 'paused' });
          persistSnapshotNow();
        } else {
          set({ hasRecoveredSession: false, isPlaying: true, status: 'playing' });
          void getNativeSessionState().then((session) => {
            if (session?.hasActiveSession && session.trackId === current.id) {
              void resumeNativeBridge();
            } else {
              void playWithNativeBridge(current, get().positionMs);
            }
          });
          persistSnapshotNow();
        }
        return;
      }
      set({ hasRecoveredSession: false });
      void playbackController.togglePlayPause();
      persistSnapshotNow();
    },

    resumeRecoveredSession: () => {
      const current = get().currentTrack;
      if (!current) return;
      set({ hasRecoveredSession: false });
      if (isYouTubeTrack(current)) {
        if (!youtubePlayerBridge.hasLoadedTrack(current.id)) {
          set({ isPlaying: true, isBuffering: true, status: 'buffering' });
          void youtubePlayerBridge.loadAndPlay(current, get().volume, get().isMuted, get().positionMs);
        } else {
          youtubePlayerBridge.play();
          set({ isPlaying: true, status: 'playing' });
        }
        return;
      }
      if (shouldUseNativeAudio(current)) {
        void getNativeSessionState().then((session) => {
          if (session?.hasActiveSession && session.trackId === current.id) {
            set({
              isPlaying: true,
              status: 'playing',
              positionMs: session.positionMs,
              durationMs: session.durationMs > 0 ? session.durationMs : get().durationMs,
            });
            void resumeNativeBridge();
          } else {
            set({ isPlaying: true, isBuffering: true, status: 'buffering' });
            void playWithNativeBridge(current, get().positionMs);
          }
        });
        return;
      }
      void playbackController.playTrack(current).then(() => {
        const pos = get().positionMs;
        if (pos > 0) playbackController.seek(pos);
      });
    },

    nextTrack: () => {
      if (isYouTubeTrack(get().currentTrack) || isYouTubeTrack(playbackController.queue.getUpcoming()[0]?.track)) {
        const nextEntry = playbackController.queue.advance(true);
        if (!nextEntry) return;
        if (isYouTubeTrack(nextEntry.track)) {
          playbackController.engine.pause();
          set({
            currentTrack: nextEntry.track,
            currentQueueEntryId: nextEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: nextEntry.track.durationMs ?? 0,
            error: null,
          });
          void youtubePlayerBridge.loadAndPlay(nextEntry.track, get().volume, get().isMuted);
        } else {
          youtubePlayerBridge.stop();
          void playbackController.playTrack(nextEntry.track);
        }
        return;
      }
      if (shouldUseNativeAudio(get().currentTrack) || shouldUseNativeAudio(playbackController.queue.getUpcoming()[0]?.track)) {
        const nextEntry = playbackController.queue.advance(true);
        if (!nextEntry) return;
        if (isYouTubeTrack(nextEntry.track)) {
          void stopNativeBridge();
          playbackController.engine.pause();
          set({
            currentTrack: nextEntry.track,
            currentQueueEntryId: nextEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: nextEntry.track.durationMs ?? 0,
            error: null,
          });
          void youtubePlayerBridge.loadAndPlay(nextEntry.track, get().volume, get().isMuted);
        } else if (shouldUseNativeAudio(nextEntry.track)) {
          set({
            currentTrack: nextEntry.track,
            currentQueueEntryId: nextEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: nextEntry.track.durationMs ?? 0,
            error: null,
          });
          void playWithNativeBridge(nextEntry.track, 0);
        } else {
          void stopNativeBridge();
          void playbackController.playTrack(nextEntry.track);
        }
        return;
      }
      void playbackController.next();
    },

    previousTrack: () => {
      if (shouldUseNativeAudio(get().currentTrack)) {
        if (get().positionMs > 3000) {
          void seekNativeBridge(0);
          set({ positionMs: 0 });
          return;
        }
        const prevEntry = playbackController.queue.previous();
        if (!prevEntry) {
          void seekNativeBridge(0);
          set({ positionMs: 0 });
          return;
        }
        if (isYouTubeTrack(prevEntry.track)) {
          void stopNativeBridge();
          set({
            currentTrack: prevEntry.track,
            currentQueueEntryId: prevEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: prevEntry.track.durationMs ?? 0,
            error: null,
          });
          void youtubePlayerBridge.loadAndPlay(prevEntry.track, get().volume, get().isMuted);
        } else if (shouldUseNativeAudio(prevEntry.track)) {
          set({
            currentTrack: prevEntry.track,
            currentQueueEntryId: prevEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: prevEntry.track.durationMs ?? 0,
            error: null,
          });
          void playWithNativeBridge(prevEntry.track, 0);
        } else {
          void stopNativeBridge();
          void playbackController.playTrack(prevEntry.track);
        }
        return;
      }
      if (isYouTubeTrack(get().currentTrack)) {
        if (get().positionMs > 3000) {
          youtubePlayerBridge.seekToMs(0);
          set({ positionMs: 0 });
          return;
        }
        const prevEntry = playbackController.queue.previous();
        if (!prevEntry) {
          youtubePlayerBridge.seekToMs(0);
          set({ positionMs: 0 });
          return;
        }
        if (isYouTubeTrack(prevEntry.track)) {
          set({
            currentTrack: prevEntry.track,
            currentQueueEntryId: prevEntry.queueEntryId,
            queue: playbackController.queue.getUpcoming(),
            status: 'buffering',
            isPlaying: true,
            isBuffering: true,
            positionMs: 0,
            durationMs: prevEntry.track.durationMs ?? 0,
            error: null,
          });
          void youtubePlayerBridge.loadAndPlay(prevEntry.track, get().volume, get().isMuted);
        } else {
          youtubePlayerBridge.stop();
          void playbackController.playTrack(prevEntry.track);
        }
        return;
      }
      void playbackController.previous();
    },

    seek: (positionMs) => {
      if (isYouTubeTrack(get().currentTrack)) {
        youtubePlayerBridge.seekToMs(positionMs);
        set({ positionMs });
        return;
      }
      if (shouldUseNativeAudio(get().currentTrack)) {
        void seekNativeBridge(positionMs);
        set({ positionMs });
        return;
      }
      playbackController.seek(positionMs);
    },

    setVolume: (volume) => {
      playbackController.setVolume(volume);
      youtubePlayerBridge.setVolume(volume, get().isMuted);
      if (shouldUseNativeAudio(get().currentTrack)) {
        void setNativeVolume(get().isMuted ? 0 : volume);
        set({ volume });
        return;
      }
      if (isYouTubeTrack(get().currentTrack)) {
        set({ volume });
      }
    },

    toggleMute: () => {
      const nextMuted = !get().isMuted;
      playbackController.toggleMute();
      youtubePlayerBridge.setVolume(get().volume, nextMuted);
      if (shouldUseNativeAudio(get().currentTrack)) {
        void setNativeVolume(nextMuted ? 0 : get().volume);
        set({ isMuted: nextMuted });
        return;
      }
      if (isYouTubeTrack(get().currentTrack)) {
        set({ isMuted: nextMuted });
      }
    },

    toggleShuffle: () => {
      const nextShuffle = !get().shuffle;
      playbackController.setShuffle(nextShuffle);
      if (isNativeMobileRuntime()) {
        void setNativeShuffleMode(nextShuffle);
      }
    },

    cycleRepeat: () => {
      playbackController.cycleRepeatMode();
      if (isNativeMobileRuntime()) {
        void setNativeRepeatMode(playbackController.getState().repeatMode);
      }
    },

    setFullPlayerOpen: (open) => set({ isFullPlayerOpen: open && !isYouTubeTrack(get().currentTrack) }),
    setQueueOpen: (open) => set({ isQueueOpen: open }),
    clearStatusNotice: () => set({ statusNotice: null }),
    persistSnapshotNow,
    restoreForProfile: (profileId) => {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('relax.activeProfileId.v1', profileId);
      }
      youtubePlayerBridge.stop();
      void stopNativeBridge();
      playbackController.engine.pause();
      const snap = loadPlaybackSnapshot(profileId);
      if (snap?.track) {
        playbackController.queue.restore(snap.track, snap.queue ?? []);
        set({
          currentTrack: snap.track,
          queue: playbackController.queue.getUpcoming(),
          status: 'paused',
          isPlaying: false,
          isBuffering: false,
          positionMs: snap.positionMs ?? 0,
          durationMs: snap.durationMs ?? snap.track.durationMs ?? 0,
          shuffle: Boolean(snap.shuffle),
          repeatMode: snap.repeatMode ?? 'off',
          volume: snap.volume ?? 0.85,
          isMuted: Boolean(snap.isMuted),
          hasRecoveredSession: true,
        });
      } else {
        playbackController.clearQueue();
        set({
          currentTrack: null,
          queue: [],
          status: 'idle',
          isPlaying: false,
          isBuffering: false,
          positionMs: 0,
          durationMs: 0,
          hasRecoveredSession: false,
        });
      }
    },
  };
});
