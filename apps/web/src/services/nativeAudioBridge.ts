import type { RepeatMode, Track } from '@relax/shared-types';

export interface NativePlaybackStateEvent {
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  trackId: string;
  currentIndex: number;
}

export interface NativeTrackChangedEvent {
  trackId: string;
  currentIndex: number;
  durationMs: number;
}

export interface NativeSessionState {
  hasActiveSession: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  trackId: string;
  currentIndex: number;
  positionMs: number;
  durationMs: number;
  lastSavedTrackId?: string;
  lastSavedPositionMs?: number;
}

interface PluginListenerHandle {
  remove: () => Promise<void>;
}

interface RelaxAudioPluginInterface {
  play(opts: {
    trackId?: string;
    url: string;
    title: string;
    artist: string;
    album: string;
    artworkUrl?: string;
    positionMs?: number;
  }): Promise<void>;
  playQueue?(opts: {
    tracks: Array<{
      id: string;
      url: string;
      title: string;
      artist: string;
      album: string;
      artworkUrl?: string;
    }>;
    startIndex: number;
    positionMs?: number;
  }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  next?(): Promise<void>;
  previous?(): Promise<void>;
  seekTo(opts: { positionMs: number }): Promise<void>;
  setVolume(opts: { volume: number }): Promise<void>;
  setRepeatMode?(opts: { mode: RepeatMode }): Promise<void>;
  setShuffleMode?(opts: { enabled: boolean }): Promise<void>;
  stop(): Promise<void>;
  getPosition(): Promise<{ positionMs: number; durationMs: number; isPlaying: boolean }>;
  getSessionState?(): Promise<NativeSessionState>;
  cacheAudioData?(opts: { fileName: string; base64Data: string }): Promise<{ uri: string }>;
  addListener?(
    eventName: string,
    listenerFunc: (data: unknown) => void,
  ): Promise<PluginListenerHandle>;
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

const cachedNativeUris = new Map<string, string>();

export function isNativeMobileRuntime(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as CapacitorWindow).Capacitor;
  return Boolean(cap?.isNativePlatform?.() && cap?.Plugins?.RelaxAudio);
}

export function getNativeAudioPlugin(): RelaxAudioPluginInterface | null {
  if (!isNativeMobileRuntime()) return null;
  return (window as CapacitorWindow).Capacitor?.Plugins?.RelaxAudio ?? null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function resolveNativePlayableUri(track: Track): Promise<string | null> {
  const rawUri = track.sourceUri;
  if (!rawUri) return null;
  if (!rawUri.startsWith('blob:')) return rawUri;

  const existing = cachedNativeUris.get(track.id);
  if (existing) return existing;

  const plugin = getNativeAudioPlugin();
  if (!plugin?.cacheAudioData) return null;

  try {
    const res = await fetch(rawUri);
    const buf = await res.arrayBuffer();
    const ext = (track.audioFormat && track.audioFormat !== 'youtube_iframe')
      ? track.audioFormat
      : 'mp3';
    const fileName = `${track.id.replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
    const { uri } = await plugin.cacheAudioData({
      fileName,
      base64Data: arrayBufferToBase64(buf),
    });
    if (uri) {
      cachedNativeUris.set(track.id, uri);
      return uri;
    }
    return null;
  } catch {
    return null;
  }
}

export async function playWithNativeBridge(track: Track, positionMs = 0): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin) return false;
  const playableUri = await resolveNativePlayableUri(track);
  if (!playableUri) return false;
  try {
    await plugin.play({
      trackId: track.id,
      url: playableUri,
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

export async function playQueueWithNativeBridge(
  tracks: Track[],
  startIndex = 0,
  positionMs = 0,
): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin) return false;
  const target = tracks[startIndex] ?? tracks[0];
  if (!target) return false;

  if (!plugin.playQueue) {
    return playWithNativeBridge(target, positionMs);
  }

  const eligible = tracks.filter(
    (t) => t.providerId !== 'youtube' && t.audioFormat !== 'youtube_iframe' && Boolean(t.sourceUri),
  );
  const resolvedItems: Array<{
    id: string;
    url: string;
    title: string;
    artist: string;
    album: string;
    artworkUrl?: string;
  }> = [];

  let resolvedStartIndex = 0;
  for (const t of eligible) {
    const uri = await resolveNativePlayableUri(t);
    if (!uri) continue;
    if (t.id === target.id) {
      resolvedStartIndex = resolvedItems.length;
    }
    resolvedItems.push({
      id: t.id,
      url: uri,
      title: t.title,
      artist: t.artists.map((a) => a.name).join(', '),
      album: t.album?.title ?? '',
      artworkUrl: t.artworkUrl ?? t.album?.artworkUrl,
    });
  }

  if (resolvedItems.length === 0) return false;

  try {
    await plugin.playQueue({
      tracks: resolvedItems,
      startIndex: resolvedStartIndex,
      positionMs,
    });
    return true;
  } catch {
    return false;
  }
}

export async function pauseNativeBridge(): Promise<void> {
  await getNativeAudioPlugin()?.pause().catch(() => {});
}

export async function resumeNativeBridge(): Promise<void> {
  await getNativeAudioPlugin()?.resume().catch(() => {});
}

export async function nextNativeBridge(): Promise<void> {
  await getNativeAudioPlugin()?.next?.().catch(() => {});
}

export async function previousNativeBridge(): Promise<void> {
  await getNativeAudioPlugin()?.previous?.().catch(() => {});
}

export async function seekNativeBridge(positionMs: number): Promise<void> {
  await getNativeAudioPlugin()?.seekTo({ positionMs: Math.max(0, Math.round(positionMs)) }).catch(() => {});
}

export async function setNativeVolume(volume: number): Promise<void> {
  await getNativeAudioPlugin()?.setVolume({ volume: Math.max(0, Math.min(1, volume)) }).catch(() => {});
}

export async function setNativeRepeatMode(mode: RepeatMode): Promise<void> {
  await getNativeAudioPlugin()?.setRepeatMode?.({ mode }).catch(() => {});
}

export async function setNativeShuffleMode(enabled: boolean): Promise<void> {
  await getNativeAudioPlugin()?.setShuffleMode?.({ enabled }).catch(() => {});
}

export async function stopNativeBridge(): Promise<void> {
  await getNativeAudioPlugin()?.stop().catch(() => {});
}

export async function getNativeSessionState(): Promise<NativeSessionState | null> {
  const plugin = getNativeAudioPlugin();
  if (!plugin?.getSessionState) return null;
  try {
    return await plugin.getSessionState();
  } catch {
    return null;
  }
}

export function subscribeNativePlaybackEvents(handlers: {
  onPlaybackState?: (state: NativePlaybackStateEvent) => void;
  onTrackChanged?: (ev: NativeTrackChangedEvent) => void;
  onTrackEnded?: () => void;
}): () => void {
  const plugin = getNativeAudioPlugin();
  if (!plugin?.addListener) return () => {};

  const handles: Promise<PluginListenerHandle>[] = [];
  if (handlers.onPlaybackState) {
    handles.push(
      plugin.addListener('playbackState', (data) => {
        handlers.onPlaybackState?.(data as NativePlaybackStateEvent);
      }),
    );
  }
  if (handlers.onTrackChanged) {
    handles.push(
      plugin.addListener('trackChanged', (data) => {
        handlers.onTrackChanged?.(data as NativeTrackChangedEvent);
      }),
    );
  }
  if (handlers.onTrackEnded) {
    handles.push(
      plugin.addListener('trackEnded', () => {
        handlers.onTrackEnded?.();
      }),
    );
  }

  return () => {
    for (const h of handles) {
      void h.then((handle) => handle.remove()).catch(() => {});
    }
  };
}
