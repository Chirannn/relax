import type { Track } from '@relax/shared-types';

export interface SyncEvaluation {
  expectedPositionMs: number;
  driftMs: number;
  shouldSeek: boolean;
}

export class SessionSyncEngine {
  /**
   * Computes expected room playback position using elapsed wall/monotonic delta
   * and triggers corrective seek only when sustained drift exceeds 500 ms.
   */
  evaluateDrift(params: {
    authoritativePositionMs: number;
    isPlaying: boolean;
    elapsedSinceServerRefMs: number;
    localPositionMs: number;
    playbackSpeed?: number;
  }): SyncEvaluation {
    const speed = params.playbackSpeed ?? 1;
    const expectedPositionMs = params.isPlaying
      ? Math.max(0, Math.round(params.authoritativePositionMs + params.elapsedSinceServerRefMs * speed))
      : Math.max(0, Math.round(params.authoritativePositionMs));
    const driftMs = Math.abs(expectedPositionMs - params.localPositionMs);
    return {
      expectedPositionMs,
      driftMs,
      shouldSeek: driftMs > 500,
    };
  }

  /**
   * Validates that a participant's resolved track matches the host recording
   * without transmitting copyrighted audio or local file paths.
   */
  isRecordingCompatible(hostTrack: { durationMs: number }, localTrack: Track): boolean {
    if (!localTrack.isPlayable) return false;
    if (hostTrack.durationMs > 0 && localTrack.durationMs > 0) {
      return Math.abs(hostTrack.durationMs - localTrack.durationMs) <= 3000;
    }
    return true;
  }
}
