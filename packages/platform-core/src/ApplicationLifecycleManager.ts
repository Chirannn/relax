import type {
  AppLifecycleState,
  CrashRecoverySnapshot,
  PowerMode,
} from '@relax/shared-types';

const RECOVERY_STORAGE_KEY = 'relax.platform.recovery.v1';

export class ApplicationLifecycleManager {
  private state: AppLifecycleState = 'starting';
  private powerMode: PowerMode = 'balanced';

  getState(): AppLifecycleState {
    return this.state;
  }

  setState(next: AppLifecycleState): void {
    this.state = next;
  }

  getPowerMode(): PowerMode {
    return this.powerMode;
  }

  setPowerMode(mode: PowerMode): void {
    this.powerMode = mode;
  }

  shouldSuspendVisualizer(): boolean {
    return (
      this.state === 'background' ||
      this.state === 'minimized' ||
      this.state === 'suspended' ||
      this.powerMode === 'battery_saver'
    );
  }
}

export class CrashRecoveryManager {
  private storageKey: string;

  constructor(storageKey = RECOVERY_STORAGE_KEY) {
    this.storageKey = storageKey;
  }

  saveCheckpoint(snapshot: CrashRecoverySnapshot): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }

  loadCheckpoint(): CrashRecoverySnapshot | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return null;
      return JSON.parse(raw) as CrashRecoverySnapshot;
    } catch {
      return null;
    }
  }

  markCleanShutdown(): void {
    const existing = this.loadCheckpoint();
    if (!existing) return;
    this.saveCheckpoint({ ...existing, cleanShutdown: true, savedAt: Date.now() });
  }
}
