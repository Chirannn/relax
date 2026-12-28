import {
  getNativeAudioPlugin,
  isNativeMobileRuntime,
  type NativeBackgroundCapabilities,
  type NativeNotificationPermissionResult,
} from './nativeAudioBridge';
import { recordPlaybackDiagnostic } from './playbackDiagnostics';

const BACKGROUND_SETUP_DISMISSED_KEY = 'relax.backgroundSetup.dismissed.v1';
const BACKGROUND_SETUP_CHOICE_KEY = 'relax.backgroundSetup.choice.v1';

export interface BackgroundCapabilitySnapshot {
  bubbleEnabled?: boolean;
  bubbleAllowed?: boolean;
  isNativeAndroid: boolean;
  sdkInt: number | null;
  manufacturer: string;
  brand: string;
  model: string;
  isVivo: boolean;
  notificationsEnabled: boolean | null;
  channelEnabled: boolean | null;
  channelImportance: number | null;
  ignoringBatteryOptimizations: boolean | null;
  nativeMedia3Available: boolean;
  serviceRunning: boolean | null;
  controllerReady: boolean | null;
  playbackState: number | null;
  nativeIsPlaying: boolean | null;
  mediaItemCount: number | null;
  currentPositionMs: number | null;
  currentTrackId: string;
  currentTitle: string;
  activeNotificationVisible: boolean | null;
  foregroundServiceActive: boolean | null;
  oemBackgroundRestriction: 'unknown' | 'not_applicable';
}

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function isBackgroundSetupDismissed(): boolean {
  const storage = getSafeStorage();
  return storage?.getItem(BACKGROUND_SETUP_DISMISSED_KEY) === '1';
}

export function markBackgroundSetupHandled(choice: 'enabled' | 'later'): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(BACKGROUND_SETUP_DISMISSED_KEY, '1');
    storage.setItem(BACKGROUND_SETUP_CHOICE_KEY, choice);
  } catch {
    // ignore storage quota errors
  }
}

function mapNativeCapabilities(cap: NativeBackgroundCapabilities): BackgroundCapabilitySnapshot {
  return {
    isNativeAndroid: true,
    bubbleEnabled: cap.bubbleEnabled,
    bubbleAllowed: cap.bubbleAllowed,
    sdkInt: typeof cap.sdkInt === 'number' ? cap.sdkInt : null,
    manufacturer: cap.manufacturer ?? '',
    brand: cap.brand ?? '',
    model: cap.model ?? '',
    isVivo: Boolean(cap.isVivo),
    notificationsEnabled: typeof cap.notificationsEnabled === 'boolean' ? cap.notificationsEnabled : null,
    channelEnabled: typeof cap.channelEnabled === 'boolean' ? cap.channelEnabled : null,
    channelImportance: typeof cap.channelImportance === 'number' ? cap.channelImportance : null,
    ignoringBatteryOptimizations:
      typeof cap.ignoringBatteryOptimizations === 'boolean'
        ? cap.ignoringBatteryOptimizations
        : null,
    nativeMedia3Available: true,
    serviceRunning: typeof cap.serviceRunning === 'boolean' ? cap.serviceRunning : null,
    controllerReady: typeof cap.controllerReady === 'boolean' ? cap.controllerReady : null,
    playbackState: typeof cap.playbackState === 'number' ? cap.playbackState : null,
    nativeIsPlaying: typeof cap.isPlaying === 'boolean' ? cap.isPlaying : null,
    mediaItemCount: typeof cap.mediaItemCount === 'number' ? cap.mediaItemCount : null,
    currentPositionMs: typeof cap.currentPositionMs === 'number' ? cap.currentPositionMs : null,
    currentTrackId: cap.currentTrackId ?? '',
    currentTitle: cap.currentTitle ?? '',
    activeNotificationVisible:
      typeof cap.activeNotificationVisible === 'boolean' ? cap.activeNotificationVisible : null,
    foregroundServiceActive:
      typeof cap.foregroundServiceActive === 'boolean' ? cap.foregroundServiceActive : null,
    oemBackgroundRestriction: cap.isVivo ? 'unknown' : 'not_applicable',
  };
}

export async function getBackgroundCapabilities(): Promise<BackgroundCapabilitySnapshot> {
  const plugin = getNativeAudioPlugin();
  const isNative = isNativeMobileRuntime();
  if (!plugin || typeof plugin.getBackgroundCapabilities !== 'function') {
    return {
      isNativeAndroid: isNative,
      sdkInt: null,
      manufacturer: '',
      brand: '',
      model: '',
      isVivo: false,
      notificationsEnabled: null,
      channelEnabled: null,
      channelImportance: null,
      ignoringBatteryOptimizations: null,
      nativeMedia3Available: Boolean(plugin),
      serviceRunning: null,
      controllerReady: null,
      playbackState: null,
      nativeIsPlaying: null,
      mediaItemCount: null,
      currentPositionMs: null,
      currentTrackId: '',
      currentTitle: '',
      activeNotificationVisible: null,
      foregroundServiceActive: null,
      oemBackgroundRestriction: isNative ? 'unknown' : 'not_applicable',
    };
  }
  try {
    const cap = await plugin.getBackgroundCapabilities();
    return mapNativeCapabilities(cap);
  } catch {
    return {
      isNativeAndroid: isNative,
      sdkInt: null,
      manufacturer: '',
      brand: '',
      model: '',
      isVivo: false,
      notificationsEnabled: null,
      channelEnabled: null,
      channelImportance: null,
      ignoringBatteryOptimizations: null,
      nativeMedia3Available: true,
      serviceRunning: null,
      controllerReady: null,
      playbackState: null,
      nativeIsPlaying: null,
      mediaItemCount: null,
      currentPositionMs: null,
      currentTrackId: '',
      currentTitle: '',
      activeNotificationVisible: null,
      foregroundServiceActive: null,
      oemBackgroundRestriction: 'unknown',
    };
  }
}

export async function requestBackgroundNotificationPermission(
  openSettingsIfDisabled = true,
): Promise<NativeNotificationPermissionResult | null> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || typeof plugin.requestNotificationPermission !== 'function') {
    return null;
  }
  try {
    const result = await plugin.requestNotificationPermission({ openSettingsIfDisabled });
    recordPlaybackDiagnostic({
      event: 'PERMISSION_CHECK',
      engine: 'native_media3',
      nativePluginAvailable: true,
      reason: `granted=${String(result.granted)}, status=${result.status}, channelEnabled=${String(result.channelEnabled)}`,
    });
    return result;
  } catch (err) {
    recordPlaybackDiagnostic({
      event: 'PERMISSION_CHECK',
      engine: 'native_media3',
      nativePluginAvailable: true,
      reason: err instanceof Error ? err.message : 'Notification permission request failed',
    });
    return null;
  }
}

export async function openBackgroundNotificationSettings(channelOnly = false): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || typeof plugin.openNotificationSettings !== 'function') return false;
  try {
    const res = await plugin.openNotificationSettings({ channelOnly });
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openBackgroundBatterySettings(): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || typeof plugin.openBatteryOptimizationSettings !== 'function') return false;
  try {
    const res = await plugin.openBatteryOptimizationSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function openBackgroundAppSettings(): Promise<boolean> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || typeof plugin.openAppSettings !== 'function') return false;
  try {
    const res = await plugin.openAppSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function runBackgroundPlaybackTest(): Promise<{
  ok: boolean;
  message: string;
  snapshot: BackgroundCapabilitySnapshot;
}> {
  const plugin = getNativeAudioPlugin();
  if (!plugin || typeof plugin.testBackgroundPlayback !== 'function') {
    const snapshot = await getBackgroundCapabilities();
    return {
      ok: false,
      message: snapshot.isNativeAndroid
        ? 'Native Media3 test endpoint unavailable in this APK build.'
        : 'Native Android Media3 is only available inside the RELAX Android app.',
      snapshot,
    };
  }

  try {
    const res = await plugin.testBackgroundPlayback();
    const snapshot = mapNativeCapabilities(res);
    const ready = Boolean(res.ok && res.serviceRunning && res.controllerReady);
    const message = ready
      ? res.notificationsEnabled && res.channelEnabled
        ? 'Media3 foreground service, controller, and playback notification channel are ready.'
        : 'Media3 service is running, but notifications or playback channel are disabled.'
      : 'Media3 controller could not confirm active foreground service binding.';
    recordPlaybackDiagnostic({
      event: 'BACKGROUND_TEST',
      engine: 'native_media3',
      nativePluginAvailable: true,
      reason: message,
    });
    return { ok: ready, message, snapshot };
  } catch (err) {
    const snapshot = await getBackgroundCapabilities();
    const message = err instanceof Error ? err.message : 'Background playback test failed';
    recordPlaybackDiagnostic({
      event: 'BACKGROUND_TEST',
      engine: 'native_media3',
      nativePluginAvailable: Boolean(getNativeAudioPlugin()),
      reason: message,
    });
    return { ok: false, message, snapshot };
  }
}

export async function shouldShowBackgroundSetupModal(): Promise<boolean> {
  if (!isNativeMobileRuntime() || isBackgroundSetupDismissed()) {
    return false;
  }
  const cap = await getBackgroundCapabilities();
  if (!cap.isNativeAndroid) return false;
  return (
    cap.notificationsEnabled === false ||
    cap.channelEnabled === false ||
    cap.ignoringBatteryOptimizations === false
  );
}

export async function setFloatingShortcut(enabled: boolean): Promise<void> {
  const plugin = getNativeAudioPlugin();
  if (!plugin?.setFloatingShortcut) throw new Error('Update the RELAX Android app first.');
  await plugin.setFloatingShortcut({ enabled });
}
