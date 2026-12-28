import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundPlaybackSection } from '../components/settings/BackgroundPlaybackSection';
import { BackgroundSetupModal } from '../components/shell/BackgroundSetupModal';
import {
  getBackgroundCapabilities,
  isBackgroundSetupDismissed,
  markBackgroundSetupHandled,
  shouldShowBackgroundSetupModal,
} from '../services/backgroundPermissions';
import { getSourceCapabilities } from '../services/sourceCapabilities';
import { buildIntelligentMixQueue, usePlayerShellStore } from '../store/usePlayerShellStore';

function installNativeMock(overrides: Record<string, unknown> = {}) {
  const getBackgroundCapabilities = vi.fn().mockResolvedValue({
    sdkInt: 30,
    manufacturer: 'vivo',
    brand: 'vivo',
    model: 'V2070',
    isVivo: true,
    notificationsEnabled: false,
    channelEnabled: true,
    channelImportance: 2,
    ignoringBatteryOptimizations: false,
    serviceRunning: false,
    controllerReady: false,
    ...overrides,
  });
  const requestNotificationPermission = vi.fn().mockResolvedValue({
    sdkInt: 30,
    manufacturer: 'vivo',
    brand: 'vivo',
    model: 'V2070',
    isVivo: true,
    notificationsEnabled: true,
    channelEnabled: true,
    channelImportance: 2,
    ignoringBatteryOptimizations: true,
    serviceRunning: true,
    controllerReady: true,
    granted: true,
    status: 'granted',
  });
  const openNotificationSettings = vi.fn().mockResolvedValue({ opened: true });
  const openBatteryOptimizationSettings = vi.fn().mockResolvedValue({ opened: true });
  const openAppSettings = vi.fn().mockResolvedValue({ opened: true });
  const testBackgroundPlayback = vi.fn().mockResolvedValue({
    sdkInt: 30,
    manufacturer: 'vivo',
    brand: 'vivo',
    model: 'V2070',
    isVivo: true,
    notificationsEnabled: true,
    channelEnabled: true,
    channelImportance: 2,
    ignoringBatteryOptimizations: true,
    serviceRunning: true,
    controllerReady: true,
    ok: true,
    isPlaying: false,
  });

  (window as unknown as { Capacitor?: unknown }).Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      RelaxAudio: {
        getBackgroundCapabilities,
        requestNotificationPermission,
        openNotificationSettings,
        openBatteryOptimizationSettings,
        openAppSettings,
        testBackgroundPlayback,
      },
    },
  };

  return {
    getBackgroundCapabilities,
    requestNotificationPermission,
    openNotificationSettings,
    openBatteryOptimizationSettings,
    openAppSettings,
    testBackgroundPlayback,
  };
}

describe('backgroundPermissions & Android 11 Vivo support', () => {
  beforeEach(() => {
    localStorage.clear();
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
    usePlayerShellStore.setState({ currentTrack: null, isPlaying: false });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('returns false for shouldShowBackgroundSetupModal on web', async () => {
    expect(await shouldShowBackgroundSetupModal()).toBe(false);
  });

  it('prompts once on native Android when permissions are incomplete and respects Later', async () => {
    installNativeMock();
    expect(await shouldShowBackgroundSetupModal()).toBe(true);

    markBackgroundSetupHandled('later');
    expect(isBackgroundSetupDismissed()).toBe(true);
    expect(await shouldShowBackgroundSetupModal()).toBe(false);
  });

  it('detects Vivo OEM restriction as Unknown and reads native Android 11 capabilities', async () => {
    installNativeMock();
    const cap = await getBackgroundCapabilities();
    expect(cap.isNativeAndroid).toBe(true);
    expect(cap.sdkInt).toBe(30);
    expect(cap.isVivo).toBe(true);
    expect(cap.notificationsEnabled).toBe(false);
    expect(cap.ignoringBatteryOptimizations).toBe(false);
    expect(cap.oemBackgroundRestriction).toBe('unknown');
  });

  it('renders BackgroundSetupModal on Android 11 Vivo and persists Later choice', async () => {
    vi.useFakeTimers();
    installNativeMock();
    render(<BackgroundSetupModal />);
    await vi.advanceTimersByTimeAsync(700);
    vi.useRealTimers();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Enable Background Playback' })).toBeTruthy();
    });
    expect(
      screen.getByText(
        'Allow RELAX to continue playing music when you switch applications or lock your screen.',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/Vivo \/ Funtouch OS Battery Note/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Enable Background Playback' })).toBeNull();
    });
    expect(isBackgroundSetupDismissed()).toBe(true);
  });

  it('renders BackgroundPlaybackSection with all status fields and action buttons', async () => {
    const mocks = installNativeMock({ serviceRunning: true, controllerReady: true });
    render(<BackgroundPlaybackSection />);

    await waitFor(() => {
      expect(screen.getByText('Vivo / Funtouch OS')).toBeTruthy();
    });

    expect(screen.getByText('Notifications enabled')).toBeTruthy();
    expect(screen.getByText('Playback notification channel enabled')).toBeTruthy();
    expect(screen.getByText('Battery optimization exemption')).toBeTruthy();
    expect(screen.getByText('Native Media3 availability')).toBeTruthy();
    expect(screen.getByText('Media service running')).toBeTruthy();
    expect(screen.getByText('Actual active playback engine')).toBeTruthy();
    expect(screen.getByText('Native MediaController connection')).toBeTruthy();
    expect(screen.getByText('Native player state')).toBeTruthy();
    expect(screen.getByText('Native media item count')).toBeTruthy();
    expect(screen.getByText('Current native playback position')).toBeTruthy();
    expect(screen.getByText('Foreground service status')).toBeTruthy();
    expect(screen.getByText('Fallback or rejection reason')).toBeTruthy();
    expect(screen.getByText('Background playback support for current song')).toBeTruthy();
    expect(screen.getAllByText('Unknown').length).toBeGreaterThan(0);

    expect(mocks.openNotificationSettings).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Enable Notifications' }));
    await waitFor(() => expect(mocks.openNotificationSettings).toHaveBeenCalledTimes(1));
    expect(mocks.requestNotificationPermission).not.toHaveBeenCalled();
    expect(mocks.openBatteryOptimizationSettings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Test Background Playback' }));
    expect(await screen.findByText('Play a local song first, then check again.')).toBeTruthy();
    expect(mocks.testBackgroundPlayback).not.toHaveBeenCalled();
  });

  it('rejects a retired provider before fetching or starting native playback', () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const stopMock = vi.fn().mockResolvedValue(undefined);
    installNativeMock();
    const cap = (window as unknown as { Capacitor: { Plugins: { RelaxAudio: Record<string, unknown> } } }).Capacitor;
    cap.Plugins.RelaxAudio.play = playMock;
    cap.Plugins.RelaxAudio.stop = stopMock;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected request'));
    usePlayerShellStore.setState({ statusNotice: null });
    usePlayerShellStore.getState().selectTrack({
      id: 'audius:abc123',
      title: 'Open Stream Song',
      artists: [{ id: 'audius:artist:1', name: 'Indie Artist' }],
      durationMs: 180000,
      sourceType: 'stream',
      sourceUri: '',
      providerId: 'audius',
      providerTrackId: 'abc123',
      audioFormat: 'mp3',
      isPlayable: true,
    });

    expect(usePlayerShellStore.getState().statusNotice).toContain('saved source is unavailable');
    expect(usePlayerShellStore.getState().currentTrack).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(playMock).not.toHaveBeenCalled();
    expect(stopMock).not.toHaveBeenCalled();
  });

  it('routes local audio to Android Media3', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined);
    const stopMock = vi.fn().mockResolvedValue(undefined);
    installNativeMock();
    const cap = (window as unknown as { Capacitor: { Plugins: { RelaxAudio: Record<string, unknown> } } }).Capacitor;
    cap.Plugins.RelaxAudio.play = playMock;
    cap.Plugins.RelaxAudio.stop = stopMock;

    usePlayerShellStore.getState().selectTrack({
      id: 'local:abc123',
      title: 'Open Stream Song',
      artists: [{ id: 'local:artist:1', name: 'Indie Artist' }],
      durationMs: 180000,
      sourceType: 'local',
      sourceUri: 'file:///music/test.mp3',
      providerId: 'local',
      audioFormat: 'mp3',
      isPlayable: true,
    });

    await waitFor(() => expect(playMock).toHaveBeenCalledTimes(1));
    expect(playMock).toHaveBeenCalledWith(expect.objectContaining({
      trackId: 'local:abc123', url: 'file:///music/test.mp3',
    }));
    expect(usePlayerShellStore.getState().activeEngine).toBe('native_media3');
  });

  it('separates foreground/background/native/offline capabilities and excludes YouTube from background Daily Mix', () => {
    const ytCaps = getSourceCapabilities({
      id: 'youtube:vid1',
      title: 'YT Song',
      artists: [{ id: 'a1', name: 'Artist' }],
      durationMs: 120000,
      sourceType: 'stream',
      sourceUri: 'https://www.youtube.com/embed/vid1',
      providerId: 'youtube',
      audioFormat: 'youtube_iframe',
      isPlayable: true,
    });
    expect(ytCaps.isPlayableInForeground).toBe(true);
    expect(ytCaps.isPlayableInBackground).toBe(false);
    expect(ytCaps.isNativeMedia3Compatible).toBe(false);
    expect(ytCaps.isOfflinePlayable).toBe(false);

    const localCaps = getSourceCapabilities({
      id: 'local:t1',
      title: 'Local Song',
      artists: [{ id: 'a2', name: 'Artist 2' }],
      durationMs: 120000,
      sourceType: 'local',
      sourceUri: 'file:///music/t1.mp3',
      providerId: 'local',
      providerTrackId: 't1',
      audioFormat: 'mp3',
      isPlayable: true,
    });
    expect(localCaps.isPlayableInForeground).toBe(true);
    expect(localCaps.isPlayableInBackground).toBe(true);
    expect(localCaps.isNativeMedia3Compatible).toBe(true);
    expect(localCaps.isOfflinePlayable).toBe(true);

    const mix = buildIntelligentMixQueue(
      [
        {
          id: 'youtube:vid1',
          title: 'YT Song',
          artists: [{ id: 'a1', name: 'Artist' }],
          durationMs: 120000,
          sourceType: 'stream',
          sourceUri: 'https://www.youtube.com/embed/vid1',
          providerId: 'youtube',
          audioFormat: 'youtube_iframe',
          isPlayable: true,
        },
        {
          id: 'local:t1',
          title: 'Local Song',
          artists: [{ id: 'a2', name: 'Artist 2' }],
          durationMs: 120000,
          sourceType: 'local',
          sourceUri: 'file:///music/t1.mp3',
          providerId: 'local',
          providerTrackId: 't1',
          audioFormat: 'mp3',
          isPlayable: true,
        },
      ],
      null,
      null,
      true,
    );
    expect(mix.map((t) => t.id)).toEqual(['local:t1']);
  });
});
