import { useEffect, useRef } from 'react';
import { usePlayerShellStore } from '../store/usePlayerShellStore';

// Generate a real 1-second silent PCM WAV blob URL so mobile browsers
// register an active audio session and display the OS media notification bar.
function createSilentWavUrl(): string | null {
  if (
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof Blob === 'undefined'
  ) {
    return null;
  }
  const numSamples = 8000;
  const buffer = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  new Uint8Array(buffer, 44).fill(128);
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

export function useMediaSession(): void {
  const currentTrack = usePlayerShellStore((s) => s.currentTrack);
  const isPlaying = usePlayerShellStore((s) => s.isPlaying);
  const positionMs = usePlayerShellStore((s) => s.positionMs);
  const durationMs = usePlayerShellStore((s) => s.durationMs);
  const lastPosSyncRef = useRef<number>(0);
  const anchorAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);

  // Keep a lightweight silent audio anchor active while playing so mobile browsers
  // maintain the OS media notification bar and background audio focus.
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    if (!anchorAudioRef.current) {
      const url = createSilentWavUrl();
      if (!url) return;
      silentUrlRef.current = url;
      const audio = new Audio(url);
      audio.loop = true;
      audio.volume = 0.001;
      audio.setAttribute('playsinline', 'true');
      anchorAudioRef.current = audio;
    }
    const audio = anchorAudioRef.current;
    if (isPlaying && currentTrack) {
      void audio.play().catch(() => {
        // Autoplay may be blocked until user gesture; playback itself is user-initiated
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, currentTrack]);

  useEffect(() => {
    return () => {
      if (anchorAudioRef.current) {
        anchorAudioRef.current.pause();
        anchorAudioRef.current = null;
      }
      if (silentUrlRef.current && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(silentUrlRef.current);
        silentUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

    const ms = navigator.mediaSession;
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
  }, [currentTrack, isPlaying]);

  useEffect(() => {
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
