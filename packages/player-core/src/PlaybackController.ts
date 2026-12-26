import { AudioEngineService, AudioEventEmitter, type PlatformAudioAdapter } from '@relax/audio-engine';
import type { PlaybackState, QueueEntry, RepeatMode, Track } from '@relax/shared-types';
import { PlaybackHistoryManager } from './history/PlaybackHistoryManager';
import { PlaybackPersistence } from './persistence/PlaybackPersistence';
import { QueueManager } from './queue/QueueManager';
import { CompositeTrackResolver } from './resolver/TrackResolver';

export class PlaybackController {
  public readonly events: AudioEventEmitter;
  public readonly engine: AudioEngineService;
  public readonly queue: QueueManager;
  public readonly history: PlaybackHistoryManager;
  public readonly resolver: CompositeTrackResolver;
  public readonly persistence: PlaybackPersistence;

  private loadRequestId = 0;
  private state: PlaybackState;
  private subscribers = new Set<(state: PlaybackState, queue: QueueEntry[]) => void>();

  constructor(
    adapter: PlatformAudioAdapter,
    options?: {
      resolver?: CompositeTrackResolver;
      persistence?: PlaybackPersistence;
    }
  ) {
    this.events = new AudioEventEmitter();
    this.queue = new QueueManager();
    this.history = new PlaybackHistoryManager();
    this.resolver = options?.resolver ?? new CompositeTrackResolver();
    this.persistence = options?.persistence ?? new PlaybackPersistence();

    this.state = {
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

    this.engine = new AudioEngineService(adapter, this.events, () => {
      void this.handleTrackEnded();
    });

    this.bindEngineEvents();
    this.restorePersistedState();
  }

  private bindEngineEvents(): void {
    this.events.on('STATUS_CHANGED', ({ status }) => {
      this.patchState({
        status,
        isPlaying: status === 'playing',
        isBuffering: status === 'buffering',
      });
    });

    this.events.on('TRACK_READY', ({ durationMs }) => {
      this.patchState({ durationMs });
      this.preloadUpcomingTrack();
    });

    this.events.on('POSITION_CHANGED', ({ positionMs, durationMs, bufferedMs }) => {
      this.history.updateProgress(positionMs);
      this.patchState({
        positionMs,
        durationMs: durationMs || this.state.durationMs,
        bufferedMs,
      });
    });

    this.events.on('VOLUME_CHANGED', ({ volume, isMuted }) => {
      this.patchState({ volume, isMuted });
      this.persistSnapshot();
    });

    this.events.on('PLAYBACK_ERROR', ({ error }) => {
      this.patchState({ status: 'error', isPlaying: false, error });
    });
  }

  private restorePersistedState(): void {
    const saved = this.persistence.load();
    if (!saved) return;
    this.engine.setVolume(saved.volume);
    this.engine.setMuted(saved.isMuted);
    this.queue.setShuffle(saved.shuffle);
    this.queue.setRepeatMode(saved.repeatMode);
    this.queue.restore(saved.lastTrack, saved.queue);

    const currentEntry = this.queue.getCurrentEntry();
    this.state = {
      ...this.state,
      currentTrack: currentEntry?.track ?? null,
      currentQueueEntryId: currentEntry?.queueEntryId ?? null,
      positionMs: saved.lastPositionMs,
      durationMs: currentEntry?.track.durationMs ?? 0,
      volume: saved.volume,
      isMuted: saved.isMuted,
      shuffle: saved.shuffle,
      repeatMode: saved.repeatMode,
      status: currentEntry?.track && !currentEntry.track.isPlayable ? 'unavailable' : 'idle',
    };
  }

  private persistSnapshot(): void {
    this.persistence.save({
      lastTrack: this.state.currentTrack,
      lastPositionMs: this.state.positionMs,
      queue: this.queue.getUpcoming().map((e) => e.track),
      volume: this.state.volume,
      isMuted: this.state.isMuted,
      shuffle: this.state.shuffle,
      repeatMode: this.state.repeatMode,
    });
  }

  private patchState(partial: Partial<PlaybackState>): void {
    this.state = { ...this.state, ...partial };
    this.notify();
  }

  private notify(): void {
    const upcoming = this.queue.getUpcoming();
    for (const sub of this.subscribers) {
      sub(this.state, upcoming);
    }
  }

  subscribe(listener: (state: PlaybackState, queue: QueueEntry[]) => void): () => void {
    this.subscribers.add(listener);
    listener(this.state, this.queue.getUpcoming());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  getState(): PlaybackState {
    return this.state;
  }

  private async preloadUpcomingTrack(): Promise<void> {
    const next = this.queue.getUpcoming()[0];
    if (!next || !this.resolver.canResolve(next.track)) return;
    try {
      const resolved = await this.resolver.resolve(next.track);
      this.engine.preloadNext(resolved.resolvedUri);
    } catch {
      // Preload is best-effort.
    }
  }

  private async loadAndPlayEntry(entry: QueueEntry, autoPlay = true): Promise<void> {
    const reqId = ++this.loadRequestId;
    const previousTrack = this.state.currentTrack;

    this.events.emit('TRACK_SELECTED', { track: entry.track });
    this.events.emit('TRACK_CHANGED', { previousTrack, currentTrack: entry.track });

    this.patchState({
      currentTrack: entry.track,
      currentQueueEntryId: entry.queueEntryId,
      positionMs: 0,
      bufferedMs: 0,
      durationMs: entry.track.durationMs,
      error: null,
      status: entry.track.isPlayable ? 'loading' : 'unavailable',
      isPlaying: false,
    });

    if (!entry.track.isPlayable) {
      this.patchState({
        status: 'unavailable',
        error: {
          code: 'UNAVAILABLE',
          message: entry.track.availabilityReason ?? `Track "${entry.track.title}" is unavailable.`,
          recoverable: false,
          trackId: entry.track.id,
        },
      });
      this.persistSnapshot();
      return;
    }

    try {
      const resolved = await this.resolver.resolve(entry.track);
      if (reqId !== this.loadRequestId) return;

      await this.engine.load(entry.track, resolved.resolvedUri);
      if (reqId !== this.loadRequestId) return;

      this.history.startTrack(entry.track);
      if (autoPlay) {
        await this.engine.play();
      }
      this.persistSnapshot();
    } catch (err) {
      if (reqId !== this.loadRequestId) return;
      this.patchState({
        status: 'error',
        isPlaying: false,
        error: {
          code: 'UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Unable to play track.',
          recoverable: false,
          trackId: entry.track.id,
        },
      });
    }
  }

  async playTrack(track: Track): Promise<void> {
    this.history.finishActive(false, true);
    const entry = this.queue.playSelected(track);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    await this.loadAndPlayEntry(entry, true);
  }

  async playCollection(tracks: Track[], startIndex = 0): Promise<void> {
    this.history.finishActive(false, true);
    const entry = this.queue.playCollection(tracks, startIndex);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    if (entry) {
      await this.loadAndPlayEntry(entry, true);
    }
  }

  async togglePlayPause(): Promise<void> {
    if (!this.state.currentTrack) return;
    if (this.state.isPlaying) {
      this.engine.pause();
      this.persistSnapshot();
      return;
    }

    if (this.state.status === 'idle' || this.state.status === 'ended') {
      const entry = this.queue.getCurrentEntry();
      if (entry) {
        await this.loadAndPlayEntry(entry, true);
      }
      return;
    }

    await this.engine.play();
    this.events.emit('PLAYBACK_RESUMED', { track: this.state.currentTrack });
  }

  async next(): Promise<void> {
    this.history.finishActive(false, true);
    const nextEntry = this.queue.advance(true);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    if (nextEntry) {
      await this.loadAndPlayEntry(nextEntry, true);
    } else {
      this.engine.stop();
      this.patchState({ isPlaying: false, status: 'ended' });
    }
  }

  async previous(): Promise<void> {
    if (this.state.positionMs > 3000) {
      this.seek(0);
      return;
    }
    this.history.finishActive(false, true);
    const prevEntry = this.queue.previous();
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    if (prevEntry) {
      await this.loadAndPlayEntry(prevEntry, true);
    } else {
      this.seek(0);
    }
  }

  private async handleTrackEnded(): Promise<void> {
    this.history.finishActive(true, false);
    const nextEntry = this.queue.advance(false);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    if (nextEntry) {
      await this.loadAndPlayEntry(nextEntry, true);
    } else {
      this.patchState({ isPlaying: false, status: 'ended' });
      this.persistSnapshot();
    }
  }

  seek(positionMs: number): void {
    this.engine.seek(positionMs);
    this.patchState({ positionMs: Math.max(0, positionMs) });
  }

  setVolume(volume: number): void {
    this.engine.setVolume(volume);
  }

  toggleMute(): void {
    this.engine.setMuted(!this.state.isMuted);
  }

  setShuffle(enabled: boolean): void {
    this.queue.setShuffle(enabled);
    this.patchState({ shuffle: enabled });
    this.events.emit('SHUFFLE_CHANGED', { shuffle: enabled });
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    this.persistSnapshot();
  }

  cycleRepeatMode(): RepeatMode {
    const mode = this.queue.cycleRepeatMode();
    this.patchState({ repeatMode: mode });
    this.events.emit('REPEAT_CHANGED', { repeatMode: mode });
    this.persistSnapshot();
    return mode;
  }

  enqueue(track: Track): QueueEntry {
    const entry = this.queue.enqueue(track);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    this.notify();
    this.persistSnapshot();
    return entry;
  }

  playNext(track: Track): QueueEntry {
    const entry = this.queue.playNext(track);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    this.notify();
    this.persistSnapshot();
    return entry;
  }

  removeQueueEntry(queueEntryId: string): void {
    this.queue.removeByEntryId(queueEntryId);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    this.notify();
    this.persistSnapshot();
  }

  reorderQueue(fromIndex: number, toIndex: number): void {
    this.queue.reorder(fromIndex, toIndex);
    this.events.emit('QUEUE_UPDATED', { queue: this.queue.getUpcoming() });
    this.notify();
    this.persistSnapshot();
  }

  clearQueue(): void {
    this.queue.clear();
    this.events.emit('QUEUE_UPDATED', { queue: [] });
    this.notify();
    this.persistSnapshot();
  }

  dispose(): void {
    this.subscribers.clear();
    this.engine.dispose();
  }
}
