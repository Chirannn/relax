import type { Track } from '@relax/shared-types';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  loadPlaylist: (opts: { list: string; listType: 'playlist' }) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YouTubeBridgeCallbacks {
  onStateChange?: (isPlaying: boolean, isBuffering: boolean) => void;
  onProgress?: (positionMs: number, durationMs: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
}

let apiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment.'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize.'));
      }
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('Failed to load YouTube IFrame API.'));
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}

function extractYouTubeTarget(track: Track): { isPlaylist: boolean; id: string } {
  const raw = (track.providerTrackId ?? track.id).replace('youtube:', '');
  if (raw.startsWith('playlist:')) {
    return { isPlaylist: true, id: raw.replace('playlist:', '') };
  }
  return { isPlaylist: false, id: raw };
}

class YouTubePlayerBridge {
  private container: HTMLElement | null = null;
  private player: YTPlayerInstance | null = null;
  private playerReady = false;
  private pendingTrack: { track: Track; volume: number; isMuted: boolean } | null = null;
  private callbacks: YouTubeBridgeCallbacks = {};
  private progressTimer: number | null = null;
  private shouldKeepPlaying = false;
  private visibilityBound = false;
  private loadedTrackId: string | null = null;
  private pendingSeekMs = 0;

  private bindVisibilityHandler(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.shouldKeepPlaying || !this.player || !this.playerReady) return;
      if (document.visibilityState === 'hidden') {
        window.setTimeout(() => {
          if (this.shouldKeepPlaying && this.player && this.playerReady) {
            try {
              if (this.player.getPlayerState() !== 1) {
                this.player.playVideo();
              }
            } catch {
              // Ignore if browser blocks background iframe playback
            }
          }
        }, 200);
      } else if (document.visibilityState === 'visible') {
        try {
          if (this.player.getPlayerState() !== 1) {
            this.player.playVideo();
          }
        } catch {
          // Ignore transient player state errors
        }
      }
    });
  }

  setCallbacks(callbacks: YouTubeBridgeCallbacks): void {
    this.callbacks = callbacks;
  }

  attachContainer(el: HTMLElement | null): void {
    this.container = el;
    if (!el) {
      this.stopProgressTimer();
      this.player?.destroy();
      this.player = null;
      this.playerReady = false;
    }
  }

  private startProgressTimer(): void {
    if (this.progressTimer !== null || typeof window === 'undefined') return;
    this.progressTimer = window.setInterval(() => {
      if (!this.player || !this.playerReady) return;
      try {
        const currentSec = this.player.getCurrentTime?.() ?? 0;
        const durationSec = this.player.getDuration?.() ?? 0;
        if (Number.isFinite(currentSec) && Number.isFinite(durationSec)) {
          this.callbacks.onProgress?.(
            Math.max(0, Math.round(currentSec * 1000)),
            Math.max(0, Math.round(durationSec * 1000))
          );
        }
      } catch {
        // Ignore transient iframe read errors
      }
    }, 300);
  }

  private stopProgressTimer(): void {
    if (this.progressTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.progressTimer);
      this.progressTimer = null;
    }
  }

  private async ensurePlayer(initialVideoId?: string): Promise<YTPlayerInstance> {
    if (this.player && this.playerReady) return this.player;
    if (!this.container) {
      throw new Error('YouTube audio host is not mounted.');
    }

    const YT = await loadYouTubeIframeApi();
    if (this.player && this.playerReady) return this.player;

    return new Promise<YTPlayerInstance>((resolve) => {
      const hostEl = this.container!;
      this.player = new YT.Player(hostEl, {
        height: '1',
        width: '1',
        videoId: initialVideoId,
        playerVars: {
          autoplay: 1,
          controls: 0,
          rel: 0,
          playsinline: 1,
        },
        events: {
          onReady: (ev) => {
            this.playerReady = true;
            this.startProgressTimer();
            if (this.pendingTrack) {
              const pending = this.pendingTrack;
              this.pendingTrack = null;
              this.applyTrack(ev.target, pending.track, pending.volume, pending.isMuted);
            }
            resolve(ev.target);
          },
          onStateChange: (ev) => {
            // YT.PlayerState: 0=ENDED, 1=PLAYING, 2=PAUSED, 3=BUFFERING
            if (ev.data === 1) {
              if (this.pendingSeekMs > 0 && this.player && this.playerReady) {
                const targetMs = this.pendingSeekMs;
                this.pendingSeekMs = 0;
                this.player.seekTo(targetMs / 1000, true);
              }
              this.callbacks.onStateChange?.(true, false);
            } else if (ev.data === 2) {
              if (this.shouldKeepPlaying && typeof document !== 'undefined' && document.hidden) {
                window.setTimeout(() => {
                  if (this.shouldKeepPlaying && this.player && this.playerReady) {
                    try {
                      this.player.playVideo();
                    } catch {
                      // Ignore
                    }
                  }
                }, 150);
                return;
              }
              this.callbacks.onStateChange?.(false, false);
            } else if (ev.data === 3) {
              this.callbacks.onStateChange?.(true, true);
            } else if (ev.data === 0) {
              this.shouldKeepPlaying = false;
              this.callbacks.onStateChange?.(false, false);
              this.callbacks.onEnded?.();
            }
          },
          onError: () => {
            this.callbacks.onStateChange?.(false, false);
            this.callbacks.onError?.('Unable to play this YouTube track.');
          },
        },
      });
    });
  }

  private applyTrack(player: YTPlayerInstance, track: Track, volume: number, isMuted: boolean): void {
    const target = extractYouTubeTarget(track);
    player.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
    if (isMuted) {
      player.mute();
    } else {
      player.unMute();
    }
    if (target.isPlaylist) {
      player.loadPlaylist({ list: target.id, listType: 'playlist' });
    } else {
      player.loadVideoById(target.id);
    }
  }

  hasLoadedTrack(trackId?: string): boolean {
    if (!this.player || !this.playerReady || !this.loadedTrackId) return false;
    return trackId ? this.loadedTrackId === trackId : true;
  }

  async loadAndPlay(track: Track, volume: number, isMuted: boolean, startPositionMs = 0): Promise<void> {
    this.bindVisibilityHandler();
    this.shouldKeepPlaying = true;
    this.loadedTrackId = track.id;
    this.pendingSeekMs = Math.max(0, startPositionMs);
    this.pendingTrack = { track, volume, isMuted };
    const target = extractYouTubeTarget(track);
    try {
      const player = await this.ensurePlayer(target.isPlaylist ? undefined : target.id);
      if (this.pendingTrack?.track.id === track.id) {
        this.pendingTrack = null;
        this.applyTrack(player, track, volume, isMuted);
      }
    } catch (err) {
      this.callbacks.onError?.(err instanceof Error ? err.message : 'YouTube playback failed.');
    }
  }

  play(): void {
    this.bindVisibilityHandler();
    this.shouldKeepPlaying = true;
    if (this.player && this.playerReady) {
      this.player.playVideo();
    }
  }

  pause(): void {
    this.shouldKeepPlaying = false;
    if (this.player && this.playerReady) {
      this.player.pauseVideo();
    }
  }

  stop(): void {
    this.shouldKeepPlaying = false;
    this.pendingTrack = null;
    this.loadedTrackId = null;
    this.pendingSeekMs = 0;
    if (this.player && this.playerReady) {
      this.player.stopVideo();
    }
  }

  seekToMs(positionMs: number): void {
    if (this.player && this.playerReady) {
      this.player.seekTo(Math.max(0, positionMs / 1000), true);
    }
  }

  setVolume(volume: number, isMuted: boolean): void {
    if (!this.player || !this.playerReady) return;
    this.player.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
    if (isMuted) {
      this.player.mute();
    } else {
      this.player.unMute();
    }
  }
}

export const youtubePlayerBridge = new YouTubePlayerBridge();
