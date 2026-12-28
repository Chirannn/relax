import { RelaxApiClient } from '@relax/api-client';
import type { RepeatMode, Track } from '@relax/shared-types';
import { getApiBaseUrl } from '../config/apiBaseUrl';
import { recordPlaybackDiagnostic } from './playbackDiagnostics';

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

export interface NativeBackgroundCapabilities {
  bubbleEnabled?: boolean;
  bubbleAllowed?: boolean;
  sdkInt: number;
  manufacturer: string;
  brand: string;
  model: string;
  isVivo: boolean;
  notificationsEnabled: boolean;
  channelEnabled: boolean;
  channelImportance: number;
  ignoringBatteryOptimizations: boolean;
  serviceRunning: boolean;
  controllerReady: boolean;
  playbackState?: number;
  isPlaying?: boolean;
  mediaItemCount?: number;
  currentPositionMs?: number;
  currentTrackId?: string;
  currentTitle?: string;
  activeNotificationVisible?: boolean;
  foregroundServiceActive?: boolean;
}

export interface NativeNotificationPermissionResult extends NativeBackgroundCapabilities {
  granted: boolean;
  status: 'granted' | 'denied' | 'permanently_denied';
  openedSettings?: boolean;
}

interface RelaxAudioPluginInterface {
  setFloatingShortcut?(options: { enabled: boolean }): Promise<void>;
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
  appendQueue?(opts: {
    tracks: Array<{
      id: string;
      url: string;
      title: string;
      artist: string;
      album: string;
      artworkUrl?: string;
    }>;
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
  requestNotificationPermission?(opts?: {
    openSettingsIfDisabled?: boolean;
  }): Promise<NativeNotificationPermissionResult>;
  getBackgroundCapabilities?(): Promise<NativeBackgroundCapabilities>;
  openNotificationSettings?(opts?: { channelOnly?: boolean }): Promise<{ opened: boolean }>;
  openBatteryOptimizationSettings?(): Promise<{ opened: boolean }>;
  openAppSettings?(): Promise<{ opened: boolean }>;
  testBackgroundPlayback?(): Promise<
    NativeBackgroundCapabilities & { ok: boolean; isPlaying: boolean }
  >;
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
let nativeQueueEpoch = 0;

export function getNativeQueueEpoch(): number {
  return nativeQueueEpoch;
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

let lastNativeBridgeError: string | null = null;

export function getLastNativeBridgeError(): string | null {
  return lastNativeBridgeError;
}

export async function resolveNativePlayableUriWithReason(
  track: Track,
): Promise<{ uri: string | null; reason: string | null }> {
  const cached = cachedNativeUris.get(track.id);
  if (cached) return { uri: cached, reason: null };

  const rawUri = track.sourceUri;
  if (!rawUri) {
    if (
      track.sourceType === 'stream' &&
      track.providerId &&
      track.providerId !== 'youtube' &&
      track.audioFormat !== 'youtube_iframe'
    ) {
      try {
        const client = new RelaxApiClient(getApiBaseUrl());
        const providerTrackId = track.providerTrackId ?? track.id;
        const resolved = await client.resolveStreamUrl(track.providerId, providerTrackId, 'auto');
        if (resolved?.url) {
          cachedNativeUris.set(track.id, resolved.url);
          return { uri: resolved.url, reason: null };
        }
        const reason = `Stream resolution returned empty URL for ${track.providerId}`;
        lastNativeBridgeError = reason;
        recordPlaybackDiagnostic({
          event: 'NATIVE_FAILED',
          trackId: track.id,
          providerId: track.providerId,
          audioFormat: track.audioFormat,
          engine: 'native_media3',
          nativePluginAvailable: isNativeMobileRuntime(),
          reason,
        });
        return { uri: null, reason };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Stream resolution failed';
        const reason = `${track.providerId} stream resolution error: ${msg}`;
        lastNativeBridgeError = reason;
        recordPlaybackDiagnostic({
          event: 'NATIVE_FAILED',
          trackId: track.id,
          providerId: track.providerId,
          audioFormat: track.audioFormat,
          engine: 'native_media3',
          nativePluginAvailable: isNativeMobileRuntime(),
          reason,
        });
        return { uri: null, reason };
      }
    }
    const reason = 'Track has no local sourceUri or resolvable online stream provider';
    lastNativeBridgeError = reason;
    return { uri: null, reason };
  }
  if (!rawUri.startsWith('blob:')) return { uri: rawUri, reason: null };

  const plugin = getNativeAudioPlugin();
  if (!plugin?.cacheAudioData) {
    const reason = 'Native cacheAudioData bridge unavailable for local blob track';
    lastNativeBridgeError = reason;
    return { uri: null, reason };
  }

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
      return { uri, reason: null };
    }
    const reason = 'Native cacheAudioData returned empty file URI';
    lastNativeBridgeError = reason;
    return { uri: null, reason };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to cache local audio blob';
    const reason = `Local blob caching failed: ${msg}`;
    lastNativeBridgeError = reason;
    recordPlaybackDiagnostic({
      event: 'NATIVE_FAILED',
      trackId: track.id,
      providerId: track.providerId,
      audioFormat: track.audioFormat,
      engine: 'native_media3',
      nativePluginAvailable: isNativeMobileRuntime(),
      reason,
    });
    return { uri: null, reason };
  }
}

export async function resolveNativePlayableUri(track: Track): Promise<string | null> {
  const res = await resolveNativePlayableUriWithReason(track);
  return res.uri;
}

export async function playWithNativeBridge(track: Track, positionMs = 0): Promise<boolean> {
  const epoch = ++nativeQueueEpoch;
  const plugin = getNativeAudioPlugin();
  if (!plugin) return false;
  const playableUri = await resolveNativePlayableUri(track);
  if (!playableUri || epoch !== nativeQueueEpoch) return false;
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

interface NativeQueueItemPayload {
  id: string;
  url: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl?: string;
}

function toNativeQueueItem(track: Track, url: string): NativeQueueItemPayload {
  return {
    id: track.id,
    url,
    title: track.title,
    artist: track.artists.map((a) => a.name).join(', '),
    album: track.album?.title ?? '',
    artworkUrl: track.artworkUrl ?? track.album?.artworkUrl,
  };
}

export async function playQueueWithNativeBridge(
  tracks: Track[],
  startIndex = 0,
  positionMs = 0,
): Promise<boolean> {
  const epoch = ++nativeQueueEpoch;
  const plugin = getNativeAudioPlugin();
  if (!plugin) return false;
  const target = tracks[startIndex] ?? tracks[0];
  if (!target) return false;

  if (!plugin.playQueue) {
    return playWithNativeBridge(target, positionMs);
  }

  // 1. Prioritize resolving and starting the selected track immediately
  const targetUri = await resolveNativePlayableUri(target);
  if (!targetUri || epoch !== nativeQueueEpoch) return false;

  const upcomingEligible = tracks
    .slice(startIndex + 1)
    .filter(
      (t) =>
        t.id !== target.id &&
        t.isPlayable &&
        t.providerId !== 'youtube' &&
        t.audioFormat !== 'youtube_iframe' &&
        (Boolean(t.sourceUri) || (t.sourceType === 'stream' && Boolean(t.providerId))),
    );

  const supportsAppendQueue = typeof plugin.appendQueue === 'function';

  // If all upcoming tracks are already direct/cached URIs (no blob: or stream resolution needed), send full queue in one call
  const allFast = upcomingEligible.every(
    (t) => (Boolean(t.sourceUri) && !t.sourceUri?.startsWith('blob:')) || cachedNativeUris.has(t.id),
  );
  if (allFast) {
    const fastItems: NativeQueueItemPayload[] = [toNativeQueueItem(target, targetUri)];
    for (const t of upcomingEligible) {
      const fastUri = cachedNativeUris.get(t.id) ?? t.sourceUri;
      if (fastUri) fastItems.push(toNativeQueueItem(t, fastUri));
    }
    try {
      await plugin.playQueue({ tracks: fastItems, startIndex: 0, positionMs });
      return true;
    } catch {
      return false;
    }
  }

  // Backward-compatible fallback for older APKs without appendQueue: resolve concurrently in bounded batches and send full queue
  if (!supportsAppendQueue) {
    const fullItems: NativeQueueItemPayload[] = [toNativeQueueItem(target, targetUri)];
    const BATCH_SIZE = 3;
    for (let i = 0; i < upcomingEligible.length; i += BATCH_SIZE) {
      if (epoch !== nativeQueueEpoch) return false;
      const batch = upcomingEligible.slice(i, i + BATCH_SIZE);
      const resolved = await Promise.all(
        batch.map(async (t) => {
          const uri = await resolveNativePlayableUri(t);
          return uri ? toNativeQueueItem(t, uri) : null;
        }),
      );
      if (epoch !== nativeQueueEpoch) return false;
      for (const item of resolved) {
        if (item) fullItems.push(item);
      }
    }
    try {
      await plugin.playQueue({ tracks: fullItems, startIndex: 0, positionMs });
      return true;
    } catch {
      return false;
    }
  }

  // Newer APKs with appendQueue: start selected track immediately, then prefetch & append remaining tracks in bounded batches of 3
  try {
    await plugin.playQueue({
      tracks: [toNativeQueueItem(target, targetUri)],
      startIndex: 0,
      positionMs,
    });
  } catch {
    return false;
  }

  if (upcomingEligible.length > 0) {
    void (async () => {
      const BATCH_SIZE = 3;
      const appendedIds = new Set<string>([target.id]);
      for (let i = 0; i < upcomingEligible.length; i += BATCH_SIZE) {
        if (epoch !== nativeQueueEpoch) return;
        const batch = upcomingEligible.slice(i, i + BATCH_SIZE);
        const resolved = await Promise.all(
          batch.map(async (t) => {
            try {
              const uri = await resolveNativePlayableUri(t);
              return uri ? toNativeQueueItem(t, uri) : null;
            } catch {
              return null;
            }
          }),
        );
        if (epoch !== nativeQueueEpoch) return;
        const validItems = resolved.filter(
          (item): item is NativeQueueItemPayload => item !== null && !appendedIds.has(item.id),
        );
        for (const item of validItems) appendedIds.add(item.id);
        if (validItems.length > 0) {
          await plugin.appendQueue?.({ tracks: validItems }).catch(() => {});
        }
      }
    })();
  }

  return true;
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
  nativeQueueEpoch += 1;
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
