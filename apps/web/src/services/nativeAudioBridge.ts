import type { Track } from '@relax/shared-types';

interface RelaxAudioPluginInterface {
  play(opts: {
    url: string;
    title: string;
    artist: string;
    album: string;
    artworkUrl?: string;
    positionMs?: number;
  }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  seekTo(opts: { positionMs: number }): Promise<void>;
  setVolume(opts: { volume: number }): Promise<void>;
  stop(): Promise<void>;
  getPosition(): Promise<{ positionMs: number; durationMs: number; isPlaying: boolean }>;
}

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      RelaxAudio?: RelaxAudioPluginInterface;
    };
  };
}

export function isNativeMobileRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.Plugins?.RelaxAudio);
}

export function getNativeAudioPlugin(): RelaxAudioPluginInterface | null {
  if (!isNativeMobileRuntime()) return null;
  return (window as CapacitorWindow).Capacitor?.Plugins?.RelaxAudio ?? null;
}

export async function playWithNativeBridge(track: Track, positionMs = 0): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || !track.sourceUri) return false;
  try {
    await plugin.play({
      url: track.sourceUri,
      title: track.title,
      artist: track.artists.map((a) => a.name).join(', '),
      album: track.album?.title ?? '',
      artworkUrl: track.artworkUrl ?? track.album?.artworkUrl,
      positionMs,
    });
    return true;
  } catch {
    return false;
  }
}
