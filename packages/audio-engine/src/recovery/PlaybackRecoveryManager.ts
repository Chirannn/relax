import type { AudioErrorCode, PlaybackError } from '@relax/shared-types';

const RECOVERABLE_CODES = new Set<AudioErrorCode>(['NETWORK', 'EXPIRED_URL']);

export class PlaybackRecoveryManager {
  private retryCounts = new Map<string, number>();

  constructor(private readonly maxRetries = 2) {}

  classifyError(rawError: unknown, trackId?: string): PlaybackError {
    if (rawError && typeof rawError === 'object' && 'code' in rawError) {
      const mediaErr = rawError as { code?: number; name?: string; message?: string };
      if (mediaErr.name === 'NotAllowedError') {
        return {
          code: 'AUTOPLAY_BLOCKED',
          message: 'Playback was blocked by browser autoplay policy. Press play to resume.',
          recoverable: false,
          trackId,
        };
      }
      switch (mediaErr.code) {
        case 2:
          return {
            code: 'NETWORK',
            message: 'Network interruption during audio playback.',
            recoverable: true,
            trackId,
          };
        case 3:
          return {
            code: 'DECODE',
            message: 'Audio decoding failed. The file may be corrupted.',
            recoverable: false,
            trackId,
          };
        case 4:
          return {
            code: 'UNSUPPORTED_FORMAT',
            message: 'Audio format or source is not supported on this platform.',
            recoverable: false,
            trackId,
          };
      }
    }

    const message = rawError instanceof Error ? rawError.message : 'Playback error occurred.';
    return {
      code: 'UNKNOWN',
      message,
      recoverable: false,
      trackId,
    };
  }

  canRetry(trackId: string, error: PlaybackError): boolean {
    if (!error.recoverable || !RECOVERABLE_CODES.has(error.code)) {
      return false;
    }
    const count = this.retryCounts.get(trackId) ?? 0;
    return count < this.maxRetries;
  }

  recordRetry(trackId: string): number {
    const next = (this.retryCounts.get(trackId) ?? 0) + 1;
    this.retryCounts.set(trackId, next);
    return next;
  }

  reset(trackId?: string): void {
    if (trackId) {
      this.retryCounts.delete(trackId);
    } else {
      this.retryCounts.clear();
    }
  }
}
