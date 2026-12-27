import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@relax/shared-types';
import { DownloadAppModal } from '../components/shell/DownloadAppModal';
import { clearReleaseCache } from '../services/releaseService';
import { playQueueWithNativeBridge, stopNativeBridge } from '../services/nativeAudioBridge';

describe('Download RELAX App Modal & Native Queue Optimization', () => {
  beforeEach(() => {
    clearReleaseCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  });

  it('always displays actionable download options without beforeinstallprompt and caches release info', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          latestVersion: '1.1.37',
          versionCode: 37,
          releaseNotes: 'Signed release',
          apkDownloadUrl: 'https://github.com/Chirannn/relax/releases/download/v1.1.37/relax-v1.1.37.apk',
          apkSizeBytes: 6769384,
          sha256: 'abc',
          releaseUrl: 'https://github.com/Chirannn/relax/releases/tag/v1.1.37',
          publishedAt: '2026-12-27T00:00:00Z',
          otaChannel: 'vercel-live',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const { rerender } = render(
      <DownloadAppModal
        open={true}
        onClose={() => {}}
        isStandalone={false}
        installPrompt={null}
        onInstallPwa={async () => {}}
        linkCopied={false}
        onCopyLink={async () => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Download Android APK/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Browser Install Steps/i)).toBeInTheDocument();

    // Reopening within TTL uses cached release metadata without duplicate API requests
    rerender(
      <DownloadAppModal
        open={false}
        onClose={() => {}}
        isStandalone={false}
        installPrompt={null}
        onInstallPwa={async () => {}}
        linkCopied={false}
        onCopyLink={async () => {}}
      />,
    );
    rerender(
      <DownloadAppModal
        open={true}
        onClose={() => {}}
        isStandalone={false}
        installPrompt={null}
        onInstallPwa={async () => {}}
        linkCopied={false}
        onCopyLink={async () => {}}
      />,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('handles release API failure and supports retry while keeping fallback button accessible', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new Error('Network offline'))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            latestVersion: '1.1.37',
            versionCode: 37,
            releaseNotes: '',
            apkDownloadUrl: 'https://github.com/Chirannn/relax/releases/download/v1.1.37/relax-v1.1.37.apk',
            apkSizeBytes: 6769384,
            sha256: null,
            releaseUrl: 'https://github.com/Chirannn/relax/releases/tag/v1.1.37',
            publishedAt: null,
            otaChannel: 'vercel-live',
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      );

    render(
      <DownloadAppModal
        open={true}
        onClose={() => {}}
        isStandalone={false}
        installPrompt={null}
        onInstallPwa={async () => {}}
        linkCopied={false}
        onCopyLink={async () => {}}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Network offline/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Open Official Android Releases/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Download Android APK/i })).toBeInTheDocument();
    });
  });

  it('prioritizes selected track immediately and appends remaining blob tracks incrementally', async () => {
    const mockPlayQueue = vi.fn().mockResolvedValue(undefined);
    const mockAppendQueue = vi.fn().mockResolvedValue(undefined);
    const mockCacheAudioData = vi.fn().mockImplementation(async ({ fileName }: { fileName: string }) => ({
      uri: `file:///cache/${fileName}`,
    }));

    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(new Uint8Array([1, 2, 3])),
    );

    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        RelaxAudio: {
          play: vi.fn().mockResolvedValue(undefined),
          playQueue: mockPlayQueue,
          appendQueue: mockAppendQueue,
          cacheAudioData: mockCacheAudioData,
          pause: vi.fn().mockResolvedValue(undefined),
          resume: vi.fn().mockResolvedValue(undefined),
          seekTo: vi.fn().mockResolvedValue(undefined),
          setVolume: vi.fn().mockResolvedValue(undefined),
          stop: vi.fn().mockResolvedValue(undefined),
          getPosition: vi.fn().mockResolvedValue({ positionMs: 0, durationMs: 1000, isPlaying: true }),
        },
      },
    };

    const blobTracks: Track[] = [0, 1, 2, 3].map((i) => ({
      id: `blob-${i}`,
      title: `Track ${i}`,
      artists: [{ id: `a-${i}`, name: `Artist ${i}` }],
      durationMs: 120_000,
      sourceType: 'local',
      providerId: 'local',
      sourceUri: `blob:https://relax.test/${i}`,
      audioFormat: 'mp3',
      isPlayable: true,
    }));

    const ok = await playQueueWithNativeBridge(blobTracks, 0, 0);
    expect(ok).toBe(true);
    // Track 0 starts immediately without waiting for tracks 1..3
    expect(mockPlayQueue).toHaveBeenCalledTimes(1);
    expect(mockPlayQueue).toHaveBeenCalledWith(
      expect.objectContaining({
        startIndex: 0,
        tracks: [expect.objectContaining({ id: 'blob-0', url: 'file:///cache/blob-0.mp3' })],
      }),
    );

    await waitFor(() => {
      expect(mockAppendQueue).toHaveBeenCalledWith({
        tracks: expect.arrayContaining([
          expect.objectContaining({ id: 'blob-1' }),
          expect.objectContaining({ id: 'blob-2' }),
          expect.objectContaining({ id: 'blob-3' }),
        ]),
      });
    });

    await stopNativeBridge();
  });

  it('falls back to full-queue playQueue on older APKs without appendQueue', async () => {
    const mockPlayQueue = vi.fn().mockResolvedValue(undefined);
    const mockCacheAudioData = vi.fn().mockImplementation(async ({ fileName }: { fileName: string }) => ({
      uri: `file:///cache/${fileName}`,
    }));
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      async () => new Response(new Uint8Array([4, 5, 6])),
    );

    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        RelaxAudio: {
          play: vi.fn().mockResolvedValue(undefined),
          playQueue: mockPlayQueue,
          // appendQueue intentionally omitted to simulate older APK
          cacheAudioData: mockCacheAudioData,
          pause: vi.fn().mockResolvedValue(undefined),
          resume: vi.fn().mockResolvedValue(undefined),
          seekTo: vi.fn().mockResolvedValue(undefined),
          setVolume: vi.fn().mockResolvedValue(undefined),
          stop: vi.fn().mockResolvedValue(undefined),
          getPosition: vi.fn().mockResolvedValue({ positionMs: 0, durationMs: 1000, isPlaying: true }),
        },
      },
    };

    const blobTracks: Track[] = [0, 1, 2].map((i) => ({
      id: `compat-${i}`,
      title: `Compat ${i}`,
      artists: [{ id: `a-${i}`, name: `Artist ${i}` }],
      durationMs: 120_000,
      sourceType: 'local',
      providerId: 'local',
      sourceUri: `blob:https://relax.test/compat-${i}`,
      audioFormat: 'mp3',
      isPlayable: true,
    }));

    const ok = await playQueueWithNativeBridge(blobTracks, 0, 0);
    expect(ok).toBe(true);
    expect(mockPlayQueue).toHaveBeenCalledWith(
      expect.objectContaining({
        startIndex: 0,
        tracks: expect.arrayContaining([
          expect.objectContaining({ id: 'compat-0' }),
          expect.objectContaining({ id: 'compat-1' }),
          expect.objectContaining({ id: 'compat-2' }),
        ]),
      }),
    );
  });
});
