import type { AudioEnhancementSettings, PlaybackError, PlaybackStatus, Track } from '@relax/shared-types';
import type { PlatformAudioAdapter } from './adapters/PlatformAudioAdapter';
import type { DspRuntimeMetrics } from './dsp/DspPipeline';
import { AudioEventEmitter } from './events/AudioEventEmitter';
import { PlaybackRecoveryManager } from './recovery/PlaybackRecoveryManager';

export class AudioEngineService {
  private volume = 0.85;
  private previousNonZeroVolume = 0.85;
  private isMuted = false;
  private status: PlaybackStatus = 'idle';
  private currentTrack: Track | null = null;
  private currentSourceUri: string | null = null;
  private readonly recovery = new PlaybackRecoveryManager(2);

  constructor(
    private readonly adapter: PlatformAudioAdapter,
    public readonly events: AudioEventEmitter = new AudioEventEmitter(),
    private readonly onEndedCallback?: () => void
  ) {
    this.adapter.setCallbacks({
      onReady: (durationMs) => {
        if (!this.currentTrack) return;
        this.setStatus('ready');
        this.events.emit('TRACK_READY', {
          track: this.currentTrack,
          durationMs: durationMs || this.currentTrack.durationMs,
        });
      },
      onPlay: () => {
        if (!this.currentTrack) return;
        this.setStatus('playing');
        this.events.emit('PLAYBACK_STARTED', { track: this.currentTrack });
      },
      onPause: () => {
        this.setStatus('paused');
        this.events.emit('PLAYBACK_PAUSED', {
          track: this.currentTrack,
          positionMs: this.adapter.getPositionMs(),
        });
      },
      onEnded: () => {
        if (!this.currentTrack) return;
        this.setStatus('ended');
        this.events.emit('PLAYBACK_ENDED', { track: this.currentTrack });
        this.onEndedCallback?.();
      },
      onTimeUpdate: (positionMs, durationMs, bufferedMs) => {
        this.events.emit('POSITION_CHANGED', { positionMs, durationMs, bufferedMs });
      },
      onBufferingChange: (isBuffering) => {
        if (isBuffering) {
          this.setStatus('buffering');
          this.events.emit('BUFFERING_STARTED', { track: this.currentTrack });
        } else {
          this.events.emit('BUFFERING_ENDED', { track: this.currentTrack });
        }
      },
      onError: (error) => {
        void this.handleAdapterError(error);
      },
    });
  }

  private setStatus(status: PlaybackStatus): void {
    this.status = status;
    this.events.emit('STATUS_CHANGED', { status });
  }

  private async handleAdapterError(error: PlaybackError): Promise<void> {
    if (this.currentTrack && this.currentSourceUri && this.recovery.canRetry(this.currentTrack.id, error)) {
      this.recovery.recordRetry(this.currentTrack.id);
      await this.adapter.load(this.currentSourceUri, this.currentTrack.id);
      return;
    }
    this.setStatus('error');
    this.events.emit('PLAYBACK_ERROR', { error });
  }

  async load(track: Track, resolvedUri: string): Promise<void> {
    this.recovery.reset(track.id);
    this.currentTrack = track;
    this.currentSourceUri = resolvedUri;
    this.setStatus('loading');
    this.events.emit('TRACK_LOADING', { track });
    await this.adapter.load(resolvedUri, track.id);
    this.adapter.setVolume(this.volume);
    this.adapter.setMuted(this.isMuted);
  }

  preloadNext(resolvedUri: string): void {
    this.adapter.preload?.(resolvedUri);
  }

  async play(): Promise<void> {
    await this.adapter.play();
  }

  pause(): void {
    this.adapter.pause();
  }

  stop(): void {
    this.adapter.stop();
    this.setStatus('idle');
    this.events.emit('PLAYBACK_STOPPED', { positionMs: 0 });
  }

  seek(positionMs: number): void {
    const clamped = Math.max(0, positionMs);
    this.adapter.seek(clamped);
  }

  setVolume(volume: number): void {
    const clamped = Math.min(Math.max(volume, 0), 1);
    if (clamped > 0) {
      this.previousNonZeroVolume = clamped;
    }
    this.volume = clamped;
    this.isMuted = clamped === 0;
    this.adapter.setVolume(this.volume);
    this.adapter.setMuted(this.isMuted);
    this.events.emit('VOLUME_CHANGED', { volume: this.volume, isMuted: this.isMuted });
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (!muted && this.volume === 0) {
      this.volume = this.previousNonZeroVolume > 0 ? this.previousNonZeroVolume : 0.5;
      this.adapter.setVolume(this.volume);
    }
    this.adapter.setMuted(this.isMuted);
    this.events.emit('VOLUME_CHANGED', { volume: this.volume, isMuted: this.isMuted });
  }

  getStatus(): PlaybackStatus {
    return this.status;
  }

  getVolume(): { volume: number; isMuted: boolean } {
    return { volume: this.volume, isMuted: this.isMuted };
  }

  applyEnhancements(settings: AudioEnhancementSettings): void {
    try {
      this.adapter.applyEnhancements?.(settings);
      this.events.emit('EQUALIZER_UPDATED', {
        enabled: settings.equalizerEnabled,
        presetId: settings.presetId,
        bands: settings.bands,
        preampDb: settings.preampDb,
      });
    } catch (err) {
      this.events.emit('AUDIO_PROCESSING_ERROR', {
        component: 'DspPipeline',
        message: err instanceof Error ? err.message : 'Failed to apply audio enhancements',
      });
    }
  }

  setPlaybackSpeed(speed: number, preservesPitch = true): void {
    const clamped = Math.max(0.5, Math.min(2.0, speed));
    this.adapter.setPlaybackSpeed?.(clamped, preservesPitch);
    this.events.emit('PLAYBACK_SPEED_CHANGED', { speed: clamped, preservesPitch });
  }

  async setOutputDevice(deviceId: string, label = 'System Default'): Promise<boolean> {
    const ok = (await this.adapter.setOutputDevice?.(deviceId)) ?? false;
    if (ok) {
      this.events.emit('OUTPUT_DEVICE_CHANGED', { deviceId, label });
    }
    return ok;
  }

  setNormalizationGainDb(mode: string, gainDb: number): void {
    this.adapter.setNormalizationGainDb?.(gainDb);
    this.events.emit('NORMALIZATION_UPDATED', { mode, gainDb });
  }

  getAnalyserNode(): AnalyserNode | null {
    return this.adapter.getAnalyserNode?.() ?? null;
  }

  getDspMetrics(): DspRuntimeMetrics | null {
    return this.adapter.getDspMetrics?.() ?? null;
  }

  computeFrequencyResponse(frequencies: readonly number[]): number[] {
    return this.adapter.computeFrequencyResponse?.(frequencies) ?? frequencies.map(() => 0);
  }

  dispose(): void {
    this.adapter.dispose();
    this.events.dispose();
    this.recovery.reset();
  }
}
