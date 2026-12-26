import type { HandoffState, HandoffStatus } from '@relax/shared-types';

const VALID_TRANSITIONS: Record<HandoffStatus, HandoffStatus[]> = {
  idle: ['preparing'],
  preparing: ['transferring', 'failed', 'rolled_back'],
  transferring: ['resumed', 'failed', 'rolled_back'],
  resumed: ['confirmed', 'failed', 'rolled_back'],
  confirmed: ['idle', 'preparing'],
  failed: ['idle', 'preparing', 'rolled_back'],
  rolled_back: ['idle', 'preparing'],
};

export class HandoffStateMachine {
  private state: HandoffState | null = null;

  getState(): HandoffState | null {
    return this.state ? { ...this.state } : null;
  }

  start(input: {
    handoffId?: string;
    fromDeviceId: string;
    toDeviceId: string;
    trackId?: string | null;
    trackTitle?: string | null;
    trackArtist?: string | null;
    positionSeconds: number;
    wasPlaying: boolean;
  }): HandoffState {
    if (input.fromDeviceId === input.toDeviceId) {
      throw new Error('Source and target devices must differ for playback handoff.');
    }
    this.state = {
      handoffId:
        input.handoffId ??
        `handoff_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      fromDeviceId: input.fromDeviceId,
      toDeviceId: input.toDeviceId,
      status: 'preparing',
      trackId: input.trackId ?? null,
      trackTitle: input.trackTitle ?? null,
      trackArtist: input.trackArtist ?? null,
      positionSeconds: Math.max(0, input.positionSeconds),
      wasPlaying: input.wasPlaying,
      errorMessage: null,
      updatedAt: Date.now(),
    };
    return this.getState()!;
  }

  transition(nextStatus: HandoffStatus, errorMessage?: string): HandoffState {
    if (!this.state) {
      throw new Error('No active handoff session to transition.');
    }
    const allowed = VALID_TRANSITIONS[this.state.status];
    if (!allowed.includes(nextStatus)) {
      throw new Error(
        `Invalid handoff transition: ${this.state.status} -> ${nextStatus}`,
      );
    }
    this.state = {
      ...this.state,
      status: nextStatus,
      errorMessage: errorMessage ?? null,
      updatedAt: Date.now(),
    };
    return this.getState()!;
  }

  rollback(reason: string): HandoffState {
    if (!this.state) {
      throw new Error('No active handoff session to roll back.');
    }
    return this.transition('rolled_back', reason);
  }

  reset(): void {
    this.state = null;
  }
}
