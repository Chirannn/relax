import type {
  PlatformEnvironment,
  PlatformFormFactor,
  PlatformOS,
  PlatformRuntime,
} from '@relax/shared-types';

export interface RuntimeProbeInput {
  hasTauriGlobal?: boolean;
  hasCapacitorGlobal?: boolean;
  capacitorPlatform?: string;
  navigatorPlatform?: string;
  userAgent?: string;
  maxTouchPoints?: number;
  appVersion?: string;
}

export class PlatformDetectionService {
  detect(input?: RuntimeProbeInput): PlatformEnvironment {
    const win =
      typeof window !== 'undefined'
        ? (window as unknown as Record<string, unknown>)
        : undefined;
    const nav = typeof navigator !== 'undefined' ? navigator : undefined;

    const hasTauri =
      input?.hasTauriGlobal ?? Boolean(win && ('__TAURI_INTERNALS__' in win || '__TAURI__' in win));
    const capObj = win?.Capacitor as
      | { isNativePlatform?: () => boolean; getPlatform?: () => string }
      | undefined;
    const hasCapacitor =
      input?.hasCapacitorGlobal ?? Boolean(capObj?.isNativePlatform?.());

    const runtime: PlatformRuntime = hasTauri
      ? 'tauri'
      : hasCapacitor
        ? 'capacitor'
        : 'browser';

    const capPlat = input?.capacitorPlatform ?? capObj?.getPlatform?.();
    const navPlatform = (input?.navigatorPlatform ?? nav?.platform ?? '').toLowerCase();
    const ua = (input?.userAgent ?? nav?.userAgent ?? '').toLowerCase();
    const touchPoints = input?.maxTouchPoints ?? nav?.maxTouchPoints ?? 0;

    let os: PlatformOS = 'web';
    if (runtime === 'capacitor') {
      if (capPlat === 'android' || ua.includes('android')) os = 'android';
      else if (capPlat === 'ios' || ua.includes('iphone') || ua.includes('ipad')) os = 'ios';
    } else if (runtime === 'tauri') {
      if (navPlatform.includes('win') || ua.includes('windows')) os = 'windows';
      else if (navPlatform.includes('mac') || ua.includes('macintosh')) os = 'macos';
      else os = 'linux';
    } else {
      if (ua.includes('android')) os = 'android';
      else if (ua.includes('iphone') || ua.includes('ipad')) os = 'ios';
      else if (navPlatform.includes('win')) os = 'windows';
      else if (navPlatform.includes('mac')) os = 'macos';
      else if (navPlatform.includes('linux')) os = 'linux';
      else os = 'web';
    }

    let formFactor: PlatformFormFactor = 'web';
    if (runtime === 'tauri') {
      formFactor = 'desktop';
    } else if (runtime === 'capacitor' || os === 'android' || os === 'ios') {
      formFactor = touchPoints > 1 && ua.includes('ipad') ? 'tablet' : 'mobile';
    } else if (os === 'windows' || os === 'macos' || os === 'linux') {
      formFactor = 'desktop';
    }

    return {
      os,
      runtime,
      formFactor,
      appVersion: input?.appVersion ?? '0.1.0',
      isNativeShell: runtime !== 'browser',
    };
  }
}
