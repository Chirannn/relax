import type {
  CapabilitySupportLevel,
  PlatformCapabilities,
  PlatformEnvironment,
} from '@relax/shared-types';

export class PlatformCapabilityManager {
  getCapabilities(env: PlatformEnvironment): PlatformCapabilities {
    if (env.runtime === 'tauri') {
      const isLinux = env.os === 'linux';
      return {
        nativeAudioPlayback: 'supported',
        backgroundAudio: 'supported',
        lockScreenControls: isLinux ? 'platform_dependent' : 'supported',
        systemMediaControls: isLinux ? 'platform_dependent' : 'supported',
        bluetoothMediaCommands: 'platform_dependent',
        globalShortcuts: isLinux ? 'platform_dependent' : 'supported',
        systemTray: isLinux ? 'platform_dependent' : 'supported',
        nativeNotifications: 'permission_dependent',
        backgroundDownloads: 'supported',
        localFileAccess: 'supported',
        folderAccess: 'supported',
        externalStorage: 'supported',
        secureCredentialStorage: isLinux ? 'platform_dependent' : 'supported',
        audioOutputSelection: 'platform_dependent',
        deepLinking: 'supported',
        networkClassification: 'partial',
        batteryStatus: 'platform_dependent',
        powerManagement: 'partial',
      };
    }

    if (env.runtime === 'capacitor') {
      const isIos = env.os === 'ios';
      return {
        nativeAudioPlayback: 'supported',
        backgroundAudio: 'supported',
        lockScreenControls: 'supported',
        systemMediaControls: 'supported',
        bluetoothMediaCommands: 'supported',
        globalShortcuts: 'unsupported',
        systemTray: 'unsupported',
        nativeNotifications: 'permission_dependent',
        backgroundDownloads: 'supported',
        localFileAccess: 'permission_dependent',
        folderAccess: isIos ? 'partial' : 'permission_dependent',
        externalStorage: isIos ? 'unsupported' : 'permission_dependent',
        secureCredentialStorage: 'supported',
        audioOutputSelection: 'platform_dependent',
        deepLinking: 'supported',
        networkClassification: 'supported',
        batteryStatus: 'supported',
        powerManagement: 'partial',
      };
    }

    // Browser / Web fallback
    const hasMediaSession =
      typeof navigator !== 'undefined' && 'mediaSession' in navigator;
    const hasNotifications =
      typeof Notification !== 'undefined';
    const hasFileSystemAccess =
      typeof window !== 'undefined' && 'showOpenFilePicker' in window;

    return {
      nativeAudioPlayback: 'unsupported',
      backgroundAudio: 'partial',
      lockScreenControls: hasMediaSession ? 'partial' : 'unsupported',
      systemMediaControls: hasMediaSession ? 'partial' : 'unsupported',
      bluetoothMediaCommands: hasMediaSession ? 'partial' : 'unsupported',
      globalShortcuts: 'unsupported',
      systemTray: 'unsupported',
      nativeNotifications: hasNotifications ? 'permission_dependent' : 'unsupported',
      backgroundDownloads: 'partial',
      localFileAccess: 'supported',
      folderAccess: hasFileSystemAccess ? 'partial' : 'supported',
      externalStorage: 'unsupported',
      secureCredentialStorage: 'partial',
      audioOutputSelection: 'platform_dependent',
      deepLinking: 'partial',
      networkClassification: 'partial',
      batteryStatus: 'platform_dependent',
      powerManagement: 'unsupported',
    };
  }

  isSupported(level: CapabilitySupportLevel): boolean {
    return level !== 'unsupported';
  }
}
