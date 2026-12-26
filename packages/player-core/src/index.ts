import type { PlaybackState } from '@relax/shared-types';

export { PlaybackController } from './PlaybackController';
export { PlaybackHistoryManager } from './history/PlaybackHistoryManager';
export {
  PlaybackPersistence,
  type PersistedPlaybackSnapshot,
  type StorageLike,
} from './persistence/PlaybackPersistence';
export { QueueManager } from './queue/QueueManager';
export {
  CompositeTrackResolver,
  LocalSourceAdapter,
  StreamSourceAdapter,
  type AudioSourceAdapter,
  type ResolvedAudioSource,
} from './resolver/TrackResolver';

export const INITIAL_PLAYBACK_STATE: PlaybackState = {
  status: 'idle',
  currentTrack: null,
  currentQueueEntryId: null,
  isPlaying: false,
  isBuffering: false,
  positionMs: 0,
  bufferedMs: 0,
  durationMs: 0,
  volume: 0.85,
  isMuted: false,
  shuffle: false,
  repeatMode: 'off',
  error: null,
};
