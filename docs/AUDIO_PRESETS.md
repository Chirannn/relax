# RELAX — Audio Presets

RELAX includes 20 built-in presets in `BUILTIN_EQ_PRESETS` (`EqualizerPresets.ts`):
`Flat`, `Acoustic`, `Bass Boost`, `Bass Reducer`, `Classical`, `Dance`, `Deep Bass`, `Electronic`, `Hip-Hop`, `Jazz`, `Lo-fi`, `Pop`, `Rock`, `Metal`, `Vocal Boost`, `Treble Boost`, `Treble Reducer`, `Podcast`, `Relax`, and `Custom`.

Users can save custom presets, delete custom presets, and import/export validated JSON presets (`validateImportedPreset` enforces exactly 10 finite band gains clamped to `[-12, +12]` dB).
