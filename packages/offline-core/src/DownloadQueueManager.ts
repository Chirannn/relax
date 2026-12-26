import type { DownloadRecord } from '@relax/shared-types';
import { DownloadStateMachine } from './DownloadStateMachine';

export class DownloadQueueManager {
  private readonly fsm = new DownloadStateMachine();
  private maxConcurrent = 2;

  setMaxConcurrent(n: number): void {
    this.maxConcurrent = Math.max(1, Math.min(4, Math.round(n)));
  }

  getMaxConcurrent(): number {
    return this.maxConcurrent;
  }

  selectNextToStart(records: readonly DownloadRecord[]): DownloadRecord[] {
    const activeCount = records.filter(
      (r) => r.status === 'downloading' || r.status === 'preparing' || r.status === 'verifying'
    ).length;
    const slots = Math.max(0, this.maxConcurrent - activeCount);
    if (slots === 0) return [];
    return records.filter((r) => r.status === 'queued' || r.status === 'pending').slice(0, slots);
  }

  transitionRecord(record: DownloadRecord, nextStatus: DownloadRecord['status']): DownloadRecord {
    return {
      ...record,
      status: this.fsm.transition(record.status, nextStatus),
      updatedAt: Date.now(),
    };
  }
}
