import type { Track } from '@relax/shared-types';

export interface CrossfadeCurvePoint {
  progress: number; // 0..1
  outGain: number;
  inGain: number;
}

export class CrossfadeManager {
  private durationSeconds = 0;

  setDurationSeconds(seconds: number): void {
    if (!Number.isFinite(seconds)) {
      this.durationSeconds = 0;
      return;
    }
    this.durationSeconds = Math.max(0, Math.min(12, Math.round(seconds)));
  }

  getDurationSeconds(): number {
    return this.durationSeconds;
  }

  /**
   * Equal-power crossfade curve: cos(t * pi/2) for outgoing, sin(t * pi/2) for incoming.
   * Ensures total power (out^2 + in^2 = 1) remains constant without a mid-dip or spike.
   */
  computeEqualPowerGains(progress: number): CrossfadeCurvePoint {
    const t = Math.max(0, Math.min(1, progress));
    const angle = t * (Math.PI / 2);
    return {
      progress: t,
      outGain: Math.cos(angle),
      inGain: Math.sin(angle),
    };
  }

  canCrossfade(currentTrack: Track | null, nextTrack: Track | null): boolean {
    if (this.durationSeconds <= 0 || !currentTrack || !nextTrack) return false;
    // Do not overlap unplayable or restricted streams
    if (!currentTrack.isPlayable || !nextTrack.isPlayable) {
      return false;
    }
    // Require tracks longer than 2x crossfade duration to avoid overlapping tiny clips
    const minDurationMs = this.durationSeconds * 2000;
    if (currentTrack.durationMs > 0 && currentTrack.durationMs < minDurationMs) return false;
    return true;
  }
}
