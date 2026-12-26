import type {
  PermissionStatus,
  PlatformPermissionName,
} from '@relax/shared-types';

const FORBIDDEN_PERMISSIONS = new Set([
  'contacts',
  'camera',
  'microphone',
  'precise_location',
]);

export class PermissionManager {
  private statuses = new Map<PlatformPermissionName, PermissionStatus>();

  getStatus(permission: PlatformPermissionName): PermissionStatus {
    return this.statuses.get(permission) ?? 'prompt';
  }

  setStatus(permission: PlatformPermissionName, status: PermissionStatus): void {
    this.statuses.set(permission, status);
  }

  getAll(): Record<PlatformPermissionName, PermissionStatus> {
    return {
      files: this.getStatus('files'),
      folders: this.getStatus('folders'),
      notifications: this.getStatus('notifications'),
      local_network: this.getStatus('local_network'),
      background_playback: this.getStatus('background_playback'),
      bluetooth: this.getStatus('bluetooth'),
      external_storage: this.getStatus('external_storage'),
    };
  }

  isForbiddenPermission(name: string): boolean {
    return FORBIDDEN_PERMISSIONS.has(name.toLowerCase());
  }
}

export class SecureStorageManager {
  private memoryFallback = new Map<string, string>();

  setItem(key: string, value: string): void {
    if (!key || key.includes('..') || key.includes('/') || key.includes('\\')) {
      throw new Error('Invalid secure storage key');
    }
    this.memoryFallback.set(key, value);
  }

  getItem(key: string): string | null {
    return this.memoryFallback.get(key) ?? null;
  }

  removeItem(key: string): void {
    this.memoryFallback.delete(key);
  }
}
