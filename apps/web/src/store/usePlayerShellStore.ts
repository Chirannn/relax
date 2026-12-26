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

  selectTrack: (track: Track) => void;
  playCollection: (tracks: Track[], startIndex?: number) => void;
  enqueueTrack: (track: Track) => void;
  playNextTrack: (track: Track) => void;
  removeFromQueue: (queueEntryId: string) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;
  togglePlayPause: () => void;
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
}

const initialState = playbackController.getState();

export const usePlayerShellStore = create<PlayerShellStore>((set, get) => {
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

  return {
    status: initialState.status,
    currentTrack: initialState.currentTrack,
    currentQueueEntryId: initialState.currentQueueEntryId,
    queue: playbackController.queue.getUpcoming(),
    isPlaying: initialState.isPlaying,
    isBuffering: initialState.isBuffering,
    positionMs: initialState.positionMs,
    bufferedMs: initialState.bufferedMs,
    durationMs: initialState.durationMs,
    volume: initialState.volume,
    isMuted: initialState.isMuted,
    shuffle: initialState.shuffle,
    repeatMode: initialState.repeatMode,
    error: initialState.error,
    isFullPlayerOpen: false,
    isQueueOpen: false,
    statusNotice: null,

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
        } else {
          youtubePlayerBridge.play();
          set({ isPlaying: true, status: 'playing' });
        }
        return;
      }
      void playbackController.togglePlayPause();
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
  };
});
