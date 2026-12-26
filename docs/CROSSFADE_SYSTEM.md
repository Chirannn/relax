# RELAX — Crossfade System

`CrossfadeManager` supports `0` (Off) to `12` seconds using equal-power fade curves:
- Outgoing gain: `cos(t * π / 2)`
- Incoming gain: `sin(t * π / 2)`

Total power (`outGain² + inGain² = 1`) stays constant throughout the transition. Crossfade is automatically disabled for restricted/protected streams or tracks shorter than `2 × crossfadeSeconds`.
