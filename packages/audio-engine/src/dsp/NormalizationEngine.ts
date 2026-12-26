import type { NormalizationMode, Track } from '@relax/shared-types';

export const NORMALIZATION_TARGETS_LUFS: Record<Exclude<NormalizationMode, 'off'>, number> = {
  quiet: -19,
  normal: -14,
  loud: -11,
};

export interface NormalizationResult {
  gainDb: number;
  linearGain: number;
  applied: boolean;
  reason: string;
}

export class NormalizationEngine {
  /**
   * Computes safe loudness normalization gain from ReplayGain or LUFS metadata,
   * clamping upward gain to prevent peak clipping and skipping when a provider
   * already applies server-side normalization.
   */
  computeGain(
    mode: NormalizationMode,
    options: {
      track?: Track | null;
      measuredIntegratedLufs?: number;
      replayGainTrackDb?: number;
      replayGainAlbumDb?: number;
      trackPeakLinear?: number;
      preferAlbumGain?: boolean;
      providerAlreadyNormalized?: boolean;
    } = {}
  ): NormalizationResult {
    if (mode === 'off') {
      return { gainDb: 0, linearGain: 1, applied: false, reason: 'Normalization is off' };
    }
    if (options.providerAlreadyNormalized) {
      return {
        gainDb: 0,
        linearGain: 1,
        applied: false,
        reason: 'Provider already normalizes stream loudness',
      };
    }

    const targetLufs = NORMALIZATION_TARGETS_LUFS[mode];
    let desiredGainDb = 0;
    let sourceLabel = 'none';

    if (typeof options.measuredIntegratedLufs === 'number' && Number.isFinite(options.measuredIntegratedLufs)) {
      desiredGainDb = targetLufs - options.measuredIntegratedLufs;
      sourceLabel = 'lufs';
    } else if (
      options.preferAlbumGain &&
      typeof options.replayGainAlbumDb === 'number' &&
      Number.isFinite(options.replayGainAlbumDb)
    ) {
      // ReplayGain 1.0 reference is ~ -18 LUFS; adjust relative to target
      desiredGainDb = options.replayGainAlbumDb + (targetLufs - -18);
      sourceLabel = 'replaygain_album';
    } else if (typeof options.replayGainTrackDb === 'number' && Number.isFinite(options.replayGainTrackDb)) {
      desiredGainDb = options.replayGainTrackDb + (targetLufs - -18);
      sourceLabel = 'replaygain_track';
    } else {
      // Conservative fallback when no loudness metadata is available
      return {
        gainDb: 0,
        linearGain: 1,
        applied: false,
        reason: 'No loudness metadata available for track',
      };
    }

    // Limit extreme boost/cut
    desiredGainDb = Math.max(-15, Math.min(9, desiredGainDb));

    // Peak protection against 0 dBFS
    if (
      typeof options.trackPeakLinear === 'number' &&
      Number.isFinite(options.trackPeakLinear) &&
      options.trackPeakLinear > 0
    ) {
      const maxSafeGainDb = -20 * Math.log10(options.trackPeakLinear) - 0.5;
      if (desiredGainDb > maxSafeGainDb) {
        desiredGainDb = maxSafeGainDb;
      }
    }

    const roundedDb = Math.round(desiredGainDb * 100) / 100;
    return {
      gainDb: roundedDb,
      linearGain: Math.pow(10, roundedDb / 20),
      applied: true,
      reason: `Applied ${mode} target (${targetLufs} LUFS) via ${sourceLabel}`,
    };
  }
}
