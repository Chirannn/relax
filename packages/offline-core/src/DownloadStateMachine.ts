import type { DownloadStatus } from '@relax/shared-types';

const ALLOWED_TRANSITIONS: Record<DownloadStatus, readonly DownloadStatus[]> = {
  pending: ['queued', 'preparing', 'cancelled', 'failed', 'removing'],
  queued: ['preparing', 'paused', 'waiting_for_network', 'waiting_for_wifi', 'waiting_for_storage', 'cancelled', 'removing'],
  preparing: ['downloading', 'waiting_for_network', 'waiting_for_wifi', 'waiting_for_storage', 'paused', 'failed', 'cancelled'],
  waiting_for_network: ['queued', 'preparing', 'downloading', 'paused', 'cancelled'],
  waiting_for_wifi: ['queued', 'preparing', 'downloading', 'paused', 'cancelled'],
  waiting_for_storage: ['queued', 'preparing', 'downloading', 'paused', 'cancelled', 'failed'],
  downloading: ['verifying', 'paused', 'waiting_for_network', 'failed', 'cancelled'],
  paused: ['queued', 'preparing', 'cancelled', 'removing'],
  verifying: ['completed', 'failed', 'cancelled'],
  completed: ['expired', 'license_renewal_required', 'removing'],
  failed: ['queued', 'preparing', 'cancelled', 'removing'],
  cancelled: ['queued', 'removing'],
  expired: ['license_renewal_required', 'queued', 'removing'],
  license_renewal_required: ['completed', 'expired', 'removing'],
  removing: ['removed'],
  removed: [],
};

export class DownloadStateMachine {
  canTransition(from: DownloadStatus, to: DownloadStatus): boolean {
    if (from === to) return true;
    return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
  }

  transition(from: DownloadStatus, to: DownloadStatus): DownloadStatus {
    if (!this.canTransition(from, to)) {
      throw new Error(`Invalid download state transition: ${from} -> ${to}`);
    }
    return to;
  }
}
