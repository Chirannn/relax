# RELAX — Audio Format Support Matrix

`AudioFormatDetector` inspects magic bytes + MIME/extension + `HTMLAudioElement.canPlayType()`:

| Format | Magic Byte Detection | Browser Playback |
| --- | --- | --- |
| MP3 | ID3v2 / Frame Sync | Yes (modern browsers) |
| FLAC | `fLaC` | Yes (Chrome/Firefox/Edge/Safari 11+) |
| WAV | `RIFF....WAVE` | Yes (PCM) |
| OGG / Opus | `OggS` | Browser-dependent (`canPlayType`) |
| AAC / M4A / ALAC | `ftyp` | Browser-dependent (`canPlayType`) |
| AIFF | `FORM....AIFF` | Safari / Native (Phase 18) |
| WMA | ASF header | Native / Transcode (Phase 18) |
