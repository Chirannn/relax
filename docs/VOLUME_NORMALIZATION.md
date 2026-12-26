# RELAX — Volume Normalization

`NormalizationEngine` computes safe gain adjustments from LUFS (`measuredIntegratedLufs`) or ReplayGain (`replayGainTrackDb` / `replayGainAlbumDb`) metadata:
- **Off**: `0 dB`
- **Quiet**: `-19 LUFS` target
- **Normal**: `-14 LUFS` target
- **Loud**: `-11 LUFS` target

Peak protection clamps upward gain using `trackPeakLinear` (`-20 * log10(peak) - 0.5 dB`). When `providerAlreadyNormalized` is true, RELAX skips client-side normalization to avoid double-processing.
