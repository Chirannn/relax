# RELAX — Audio Capability Matrix

| Feature | Web | Windows / Linux / macOS (Tauri Phase 18) | Android / iOS (Capacitor Phase 18) |
| --- | --- | --- | --- |
| 10-Band Equalizer | Supported (Web Audio) | Supported (WebView2/WKWebView + Native planned) | Platform-dependent / Native planned |
| Bass & Treble Shelves | Supported | Supported | Native planned |
| Stereo Balance & Mono | Supported | Supported | Native planned |
| LUFS / ReplayGain Normalization | Supported (metadata) | Supported | Native planned |
| Dynamic Range Compression | Supported | Supported | Native planned |
| Crossfade (Equal-Power) | Supported (compatible sources) | Supported | Native planned |
| Gapless Playback | Reduced-Gap | Native integration required for sample-accurate | Native integration required |
| Playback Speed (0.5×–2.0×) | Supported | Supported | Supported |
| Real-Time FFT Visualizer | Supported (non-protected sources) | Supported | Native planned |
| Output Device Selection | Supported (`setSinkId` browsers) | Native integration required | OS-controlled |
| Direct / Bit-Perfect Output | Unsupported (OS mixer) | Native integration required | Unsupported |
