import type { SleepTimerMode, SleepTimerState } from '@relax/shared-types';

export class SleepTimerManager {
  private state: SleepTimerState = {
    mode: 'off',
    remainingMs: 0,
    isPaused: false,
  };
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private onExpire?: () => void;

  setOnExpire(cb: () => void): void {
    this.onExpire = cb;
  }

  startDuration(minutes: number): SleepTimerState {
    this.stop();
    const safeMin = Math.max(1, Math.min(240, minutes));
    this.state = {
      mode: 'duration',
      remainingMs: safeMin * 60000,
      isPaused: false,
    };
    this.intervalId = setInterval(() => {
      if (this.state.isPaused || this.state.mode !== 'duration') return;
      const next = this.state.remainingMs - 1000;
      if (next <= 0) {
        this.expire();
      } else {
        this.state = { ...this.state, remainingMs: next };
      }
    }, 1000);
    return this.getState();
  }

  startEndOf(mode: Exclude<SleepTimerMode, 'off' | 'duration'>): SleepTimerState {
    this.stop();
    this.state = { mode, remainingMs: 0, isPaused: false };
    return this.getState();
  }

  extend(minutes: number): SleepTimerState {
    if (this.state.mode !== 'duration') return this.getState();
    this.state = {
      ...this.state,
      remainingMs: this.state.remainingMs + Math.max(1, minutes) * 60000,
    };
    return this.getState();
  }

  pause(): SleepTimerState {
    this.state = { ...this.state, isPaused: true };
    return this.getState();
  }

  resume(): SleepTimerState {
    this.state = { ...this.state, isPaused: false };
    return this.getState();
  }

  handleBoundaryReached(boundary: 'end_of_episode' | 'end_of_chapter' | 'end_of_track'): boolean {
    if (this.state.mode === boundary) {
      this.expire();
      return true;
    }
    return false;
  }

  private expire(): void {
    this.stop();
    this.onExpire?.();
  }

  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.state = { mode: 'off', remainingMs: 0, isPaused: false };
  }

  getState(): SleepTimerState {
    return { ...this.state };
  }
}
