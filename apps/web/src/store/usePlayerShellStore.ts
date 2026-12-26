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

function isYouTubeTrack(track: Track | null | undefined): track is Track {
  return Boolean(track && (track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe'));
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

  selectTrack: (track: Track) => void;
  playCollection: (tracks: Track[], startIndex?: number) => void;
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

  if (typeof window !== 'undefined') {
    const handleSave = () => persistSnapshotNow();
    window.addEventListener('pagehide', handleSave);
    window.addEventListener('beforeunload', handleSave);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') handleSave();
    });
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
    if (isYouTubeTrack(activeTrack) && pbState.currentTrack?.id !== activeTrack.id) {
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

    selectTrack: (track) => {
      void import('./useRecommendationStore').then((m) =>
        m.useRecommendationStore.getState().recordTrackPlay(track)
      );
      if (isYouTubeTrack(track)) {
        playbackController.engine.pause();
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
        });
        void youtubePlayerBridge.loadAndPlay(track, get().volume, get().isMuted);
        return;
      }
      youtubePlayerBridge.stop();
      void playbackController.playTrack(track);
    },

    playCollection: (tracks, startIndex = 0) => {
      const target = tracks[startIndex] ?? tracks[0];
      if (!target) return;
      void import('./useRecommendationStore').then((m) =>
        m.useRecommendationStore.getState().recordTrackPlay(target)
      );
      if (isYouTubeTrack(target)) {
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
        });
        void youtubePlayerBridge.loadAndPlay(entry.track, get().volume, get().isMuted);
        return;
      }
      youtubePlayerBridge.stop();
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
      void playbackController.next();
    },

    previousTrack: () => {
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
      playbackController.seek(positionMs);
    },

    setVolume: (volume) => {
      playbackController.setVolume(volume);
      youtubePlayerBridge.setVolume(volume, get().isMuted);
      if (isYouTubeTrack(get().currentTrack)) {
        set({ volume });
      }
    },

    toggleMute: () => {
      const nextMuted = !get().isMuted;
      playbackController.toggleMute();
      youtubePlayerBridge.setVolume(get().volume, nextMuted);
      if (isYouTubeTrack(get().currentTrack)) {
        set({ isMuted: nextMuted });
      }
    },

    toggleShuffle: () => {
      playbackController.setShuffle(!get().shuffle);
    },

    cycleRepeat: () => {
      playbackController.cycleRepeatMode();
    },

    setFullPlayerOpen: (open) => set({ isFullPlayerOpen: open }),
    setQueueOpen: (open) => set({ isQueueOpen: open }),
    clearStatusNotice: () => set({ statusNotice: null }),
    persistSnapshotNow,
    restoreForProfile: (profileId) => {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('relax.activeProfileId.v1', profileId);
      }
      youtubePlayerBridge.stop();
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
