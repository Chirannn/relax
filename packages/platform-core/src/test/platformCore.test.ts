import { describe, expect, it } from 'vitest';
import {
  ApplicationLifecycleManager,
  AudioFocusManager,
  AudioRouteManager,
  DeepLinkValidator,
  PermissionManager,
  PlatformCapabilityManager,
  PlatformDetectionService,
  SecureStorageManager,
} from '../index';

describe('platform-core', () => {
  it('detects Tauri desktop, Capacitor mobile, and Browser runtimes accurately', () => {
    const detector = new PlatformDetectionService();
    const cap = new PlatformCapabilityManager();

    const winTauri = detector.detect({
      hasTauriGlobal: true,
      navigatorPlatform: 'Win32',
    });
    expect(winTauri.runtime).toBe('tauri');
    expect(winTauri.os).toBe('windows');
    expect(winTauri.formFactor).toBe('desktop');
    expect(cap.getCapabilities(winTauri).systemTray).toBe('supported');

    const androidCap = detector.detect({
      hasCapacitorGlobal: true,
      capacitorPlatform: 'android',
    });
    expect(androidCap.runtime).toBe('capacitor');
    expect(androidCap.os).toBe('android');
    expect(androidCap.formFactor).toBe('mobile');
    expect(cap.getCapabilities(androidCap).lockScreenControls).toBe('supported');
    expect(cap.getCapabilities(androidCap).systemTray).toBe('unsupported');

    const browser = detector.detect({
      hasTauriGlobal: false,
      hasCapacitorGlobal: false,
      navigatorPlatform: 'Linux x86_64',
    });
    expect(browser.runtime).toBe('browser');
    expect(browser.isNativeShell).toBe(false);
  });

  it('enforces audio focus and headphone disconnect policies', () => {
    const focus = new AudioFocusManager();
    const transient = focus.handleFocusChange('lost_transient', true);
    expect(transient.shouldPause).toBe(true);
    const regained = focus.handleFocusChange('gained', false);
    expect(regained.shouldResumeOnRegain).toBe(true);

    const permanent = focus.handleFocusChange('lost_permanent', true);
    expect(permanent.shouldPause).toBe(true);
    expect(focus.handleFocusChange('gained', false).shouldResumeOnRegain).toBe(false);

    const routes = new AudioRouteManager();
    routes.updateRoutes([
      {
        id: 'bt_1',
        label: 'Monochrome Headphones',
        kind: 'bluetooth_headphones',
        isDefault: false,
        isActive: true,
      },
    ]);
    const disconnected = routes.updateRoutes([
      {
        id: 'spk_1',
        label: 'Built-in Speaker',
        kind: 'built_in_speaker',
        isDefault: true,
        isActive: true,
      },
    ]);
    expect(disconnected.shouldPausePlayback).toBe(true);
  });

  it('validates deep links, lifecycle power rules, permissions, and secure storage keys', () => {
    const validator = new DeepLinkValidator();
    expect(validator.parse('relax://track/trk_123')?.kind).toBe('track');
    expect(validator.parse('relax://track/trk_123?token=secret')).toBeNull();
    expect(validator.parse('javascript:alert(1)')).toBeNull();

    const lifecycle = new ApplicationLifecycleManager();
    lifecycle.setPowerMode('battery_saver');
    expect(lifecycle.shouldSuspendVisualizer()).toBe(true);

    const perms = new PermissionManager();
    expect(perms.isForbiddenPermission('contacts')).toBe(true);
    expect(perms.isForbiddenPermission('notifications')).toBe(false);

    const secure = new SecureStorageManager();
    secure.setItem('device_secret', 'abc');
    expect(secure.getItem('device_secret')).toBe('abc');
    expect(() => secure.setItem('../bad', 'x')).toThrow();
  });
});
