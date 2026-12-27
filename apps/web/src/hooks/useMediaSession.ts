import { useEffect, useRef } from 'react';
import { isNativeMobileRuntime } from '../services/nativeAudioBridge';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

export function useMediaSession(): void {
  const currentTrack = usePlayerShellStore((s) => s.currentTrack);
  const isPlaying = usePlayerShellStore((s) => s.isPlaying);
  const positionMs = usePlayerShellStore((s) => s.positionMs);
  const durationMs = usePlayerShellStore((s) => s.durationMs);
  const lastPosSyncRef = useRef<number>(0);

  const isNativeBackedTrack =
    isNativeMobileRuntime() &&
    Boolean(currentTrack) &&
    currentTrack?.providerId !== 'youtube' &&
    currentTrack?.audioFormat !== 'youtube_iframe';

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const ms = navigator.mediaSession;
    // Native Android MediaSessionService owns the notification for native-backed tracks;
    // keep WebView mediaSession cleared to prevent duplicate media notifications.
    if (isNativeBackedTrack) {
      ms.metadata = null;
      ms.playbackState = 'none';
      return;
    }

    if (currentTrack && typeof MediaMetadata !== 'undefined') {
      const artwork = currentTrack.artworkUrl ?? currentTrack.album?.artworkUrl;
      const artworkList: MediaImage[] = artwork
        ? [
            { src: artwork, sizes: '512x512' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          ]
        : [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          ];

      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artists.map((a) => a.name).join(', ') || 'RELAX',
        album: currentTrack.album?.title ?? 'RELAX',
        artwork: artworkList,
      });
    } else {
      ms.metadata = null;
    }
    ms.playbackState = isPlaying ? 'playing' : currentTrack ? 'paused' : 'none';
  }, [currentTrack, isPlaying, isNativeBackedTrack]);

  useEffect(() => {
    if (isNativeBackedTrack) return;
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (typeof ms.setPositionState === 'function' && currentTrack && durationMs > 0) {
      const now = Date.now();
      const jumped = Math.abs(positionMs - lastPosSyncRef.current) > 2500;
      if (!jumped && now - lastPosSyncRef.current < 1000) return;
      lastPosSyncRef.current = now;
      try {
        ms.setPositionState({
          duration: durationMs / 1000,
          playbackRate: isPlaying ? 1 : 0,
          position: Math.min(Math.max(0, positionMs), durationMs) / 1000,
        });
      } catch {
        // Ignore position state errors when browser rejects transient durations
      }
    }
  }, [currentTrack, isPlaying, positionMs, durationMs]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      [
        'play',
        () => {
          const state = usePlayerShellStore.getState();
          if (!state.isPlaying) state.togglePlayPause();
        },
      ],
      [
        'pause',
        () => {
          const state = usePlayerShellStore.getState();
          if (state.isPlaying) state.togglePlayPause();
        },
      ],
      ['previoustrack', () => usePlayerShellStore.getState().previousTrack()],
      ['nexttrack', () => usePlayerShellStore.getState().nextTrack()],
      [
        'seekbackward',
        (details) => {
          const offsetMs = (details.seekOffset ?? 15) * 1000;
          const pos = usePlayerShellStore.getState().positionMs;
          usePlayerShellStore.getState().seek(Math.max(0, pos - offsetMs));
        },
      ],
      [
        'seekforward',
        (details) => {
          const offsetMs = (details.seekOffset ?? 30) * 1000;
          const state = usePlayerShellStore.getState();
          state.seek(Math.min(state.durationMs || posUpper(state.positionMs, offsetMs), state.positionMs + offsetMs));
        },
      ],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            usePlayerShellStore.getState().seek(Math.round(details.seekTime * 1000));
          }
        },
      ],
      [
        'stop',
        () => {
          if (usePlayerShellStore.getState().isPlaying) {
            usePlayerShellStore.getState().togglePlayPause();
          }
        },
      ],
    ];

    for (const [action, handler] of handlers) {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported Media Session action on older browsers.
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          ms.setActionHandler(action, null);
        } catch {
          // Ignore cleanup errors.
        }
      }
    };
  }, []);
}

function posUpper(pos: number, offset: number): number {
  return pos + offset;
}
