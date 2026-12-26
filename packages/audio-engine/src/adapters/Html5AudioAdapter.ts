import type { AudioEnhancementSettings } from '@relax/shared-types';
import { AudioOutputManager } from '../dsp/AudioOutputManager';
import { DspPipeline, type DspRuntimeMetrics } from '../dsp/DspPipeline';
import { PlaybackRecoveryManager } from '../recovery/PlaybackRecoveryManager';
import type { AdapterCallbacks, AudioPlatform, PlatformAudioAdapter } from './PlatformAudioAdapter';

export class Html5AudioAdapter implements PlatformAudioAdapter {
  readonly platform: AudioPlatform = 'web';
  private audio: HTMLAudioElement | null = null;
  private preloadAudio: HTMLAudioElement | null = null;
  private callbacks: AdapterCallbacks = {};
  private currentTrackId?: string;
  private lastTimeEmit = 0;
  private readonly recovery = new PlaybackRecoveryManager();
  private readonly outputManager = new AudioOutputManager();
  private boundHandlers: Array<[string, EventListener]> = [];
  private audioCtx: AudioContext | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private dsp: DspPipeline | null = null;
  private lastEnhancements: AudioEnhancementSettings | null = null;

  constructor(private readonly createAudioElement?: () => HTMLAudioElement) {}

  private ensureAudio(): HTMLAudioElement {
    if (this.audio) return this.audio;
    if (this.createAudioElement) {
      this.audio = this.createAudioElement();
    } else if (typeof Audio !== 'undefined') {
      this.audio = new Audio();
    } else {
      throw new Error('HTML5 Audio is not supported in this environment.');
    }
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';
    this.attachListeners(this.audio);
    return this.audio;
  }

  private attachListeners(el: HTMLAudioElement): void {
    const on = (event: string, handler: EventListener) => {
      el.addEventListener(event, handler);
      this.boundHandlers.push([event, handler]);
    };

    on('loadedmetadata', () => {
      const durationMs = Number.isFinite(el.duration) ? Math.round(el.duration * 1000) : 0;
      this.callbacks.onReady?.(durationMs);
    });

    on('play', () => {
      this.callbacks.onBufferingChange?.(false);
      this.callbacks.onPlay?.();
    });

    on('pause', () => {
      if (!el.ended) {
        this.callbacks.onPause?.();
      }
    });

    on('ended', () => {
      this.callbacks.onEnded?.();
    });

    on('waiting', () => {
      this.callbacks.onBufferingChange?.(true);
    });

    on('playing', () => {
      this.callbacks.onBufferingChange?.(false);
    });

    on('timeupdate', () => {
      const now = Date.now();
      if (now - this.lastTimeEmit < 200) return;
      this.lastTimeEmit = now;
      this.callbacks.onTimeUpdate?.(this.getPositionMs(), this.getDurationMs(), this.getBufferedMs(el));
    });

    on('error', () => {
      const err = this.recovery.classifyError(el.error, this.currentTrackId);
      this.callbacks.onBufferingChange?.(false);
      this.callbacks.onError?.(err);
    });
  }

  private getBufferedMs(el: HTMLAudioElement): number {
    try {
      if (el.buffered && el.buffered.length > 0) {
        return Math.round(el.buffered.end(el.buffered.length - 1) * 1000);
      }
    } catch {
      // Ignore range errors when media is not ready.
    }
    return 0;
  }

  setCallbacks(callbacks: AdapterCallbacks): void {
    this.callbacks = callbacks;
  }

  async load(sourceUri: string, trackId?: string): Promise<void> {
    const el = this.ensureAudio();
    this.currentTrackId = trackId;
    if (el.src && el.src.startsWith('blob:') && el.src !== sourceUri) {
      URL.revokeObjectURL(el.src);
    }
    el.pause();
    el.src = sourceUri;
    el.load();
  }

  preload(sourceUri: string): void {
    if (!sourceUri || typeof Audio === 'undefined') return;
    if (!this.preloadAudio) {
      this.preloadAudio = this.createAudioElement ? this.createAudioElement() : new Audio();
      this.preloadAudio.preload = 'auto';
    }
    if (this.preloadAudio.src !== sourceUri) {
      this.preloadAudio.src = sourceUri;
    }
  }

  async play(): Promise<void> {
    const el = this.ensureAudio();
    this.ensureDspGraph(el);
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignore resume errors if user gesture is still pending
      }
    }
    try {
      await el.play();
    } catch (err) {
      const classified = this.recovery.classifyError(err, this.currentTrackId);
      this.callbacks.onError?.(classified);
      throw err;
    }
  }

  private ensureDspGraph(el: HTMLAudioElement): void {
    if (this.dsp) return;
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      el.crossOrigin = 'anonymous';
      this.audioCtx = new AudioCtx();
      this.mediaSource = this.audioCtx.createMediaElementSource(el);
      this.dsp = new DspPipeline(this.audioCtx);
      this.mediaSource.connect(this.dsp.getInputNode());
      if (this.lastEnhancements) {
        this.dsp.applySettings(this.lastEnhancements);
      }
    } catch {
      // Fallback gracefully to direct HTML5 Audio playback without DSP
      this.dsp = null;
    }
  }

  setPlaybackSpeed(speed: number, preservesPitch: boolean): void {
    if (!this.audio) return;
    const clamped = Math.max(0.5, Math.min(2.0, speed));
    this.audio.playbackRate = clamped;
    const pitchCapable = this.audio as HTMLAudioElement & { preservesPitch?: boolean };
    if ('preservesPitch' in pitchCapable) {
      pitchCapable.preservesPitch = preservesPitch;
    }
  }

  async setOutputDevice(deviceId: string): Promise<boolean> {
    return this.outputManager.applyOutputDevice(this.audio, deviceId);
  }

  applyEnhancements(settings: AudioEnhancementSettings): void {
    this.lastEnhancements = settings;
    this.setPlaybackSpeed(settings.playbackSpeed, settings.preservesPitch);
    this.dsp?.applySettings(settings);
  }

  setNormalizationGainDb(gainDb: number): void {
    this.dsp?.setNormalizationGainDb(gainDb);
  }

  getAnalyserNode(): AnalyserNode | null {
    return this.dsp?.getAnalyserNode() ?? null;
  }

  getDspMetrics(): DspRuntimeMetrics | null {
    return this.dsp?.getMetrics() ?? null;
  }

  computeFrequencyResponse(frequencies: readonly number[]): number[] {
    return this.dsp?.computeFrequencyResponse(frequencies) ?? frequencies.map(() => 0);
  }

  pause(): void {
    this.audio?.pause();
  }

  stop(): void {
    if (!this.audio) return;
    this.audio.pause();
    this.audio.currentTime = 0;
  }

  seek(positionMs: number): void {
    if (!this.audio) return;
    const durationSec = Number.isFinite(this.audio.duration) ? this.audio.duration : Infinity;
    const targetSec = Math.min(Math.max(positionMs / 1000, 0), durationSec);
    if (Number.isFinite(targetSec)) {
      this.audio.currentTime = targetSec;
      this.callbacks.onTimeUpdate?.(
        Math.round(targetSec * 1000),
        this.getDurationMs(),
        this.getBufferedMs(this.audio)
      );
    }
  }

  setVolume(volume: number): void {
    if (!this.audio) return;
    this.audio.volume = Math.min(Math.max(volume, 0), 1);
  }

  setMuted(muted: boolean): void {
    if (!this.audio) return;
    this.audio.muted = muted;
  }

  getPositionMs(): number {
    if (!this.audio || !Number.isFinite(this.audio.currentTime)) return 0;
    return Math.round(this.audio.currentTime * 1000);
  }

  getDurationMs(): number {
    if (!this.audio || !Number.isFinite(this.audio.duration)) return 0;
    return Math.round(this.audio.duration * 1000);
  }

  dispose(): void {
    if (this.audio) {
      this.audio.pause();
      for (const [event, handler] of this.boundHandlers) {
        this.audio.removeEventListener(event, handler);
      }
      if (this.audio.src.startsWith('blob:')) {
        URL.revokeObjectURL(this.audio.src);
      }
      this.audio.src = '';
    }
    this.boundHandlers = [];
    this.audio = null;
    if (this.preloadAudio) {
      this.preloadAudio.src = '';
      this.preloadAudio = null;
    }
  }
}
