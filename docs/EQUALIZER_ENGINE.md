# RELAX — Ten-Band Graphic Equalizer Engine

- **Bands**: `31 Hz`, `62 Hz`, `125 Hz`, `250 Hz`, `500 Hz`, `1 kHz`, `2 kHz`, `4 kHz`, `8 kHz`, `16 kHz`.
- **Filter Type**: Web Audio `BiquadFilterNode` (`type = 'peaking'`, `Q = 1.414`).
- **Gain Range**: `-12.0 dB` to `+12.0 dB` per band with smooth `setTargetAtTime` transitions (`15 ms` time constant).
- **Frequency Response Curve**: Computed via `BiquadFilterNode.getFrequencyResponse()` across EQ + Bass/Treble shelves and rendered as a monochrome `#FFFFFF` SVG curve in `EqualizerPanel.tsx`.
