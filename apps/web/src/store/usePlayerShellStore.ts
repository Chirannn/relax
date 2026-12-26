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
      if (track.providerId === 'youtube' || track.audioFormat === 'youtube_iframe') {
        playbackController.engine.pause();
        set({
          currentTrack: track,
          isPlaying: true,
          isFullPlayerOpen: true,
          error: null,
          statusNotice: 'Playing via official YouTube Player',
        });
        return;
      }
      void playbackController.playTrack(track);
    },

    playCollection: (tracks, startIndex = 0) => {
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
      if (!get().currentTrack) {
        set({ statusNotice: 'Select a track from your library or a connected provider to play.' });
        return;
      }
      void playbackController.togglePlayPause();
    },

    nextTrack: () => {
      void playbackController.next();
    },

    previousTrack: () => {
      void playbackController.previous();
    },

    seek: (positionMs) => {
      playbackController.seek(positionMs);
    },

    setVolume: (volume) => {
      playbackController.setVolume(volume);
    },

    toggleMute: () => {
      playbackController.toggleMute();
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
