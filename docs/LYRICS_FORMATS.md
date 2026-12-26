# RELAX — Supported Lyrics Formats

`LrcParser` (`packages/lyrics-engine/src/LrcParser.ts`) supports:
- **Standard LRC**: `[mm:ss.xx]` timestamps, multi-timestamp lines (`[00:05.00][00:25.00]`), metadata tags, `[offset:±ms]`.
- **Enhanced LRC**: Inline `<mm:ss.xx>` word-level timestamps.
- **WebVTT**: Cue timestamp blocks (`HH:MM:SS.mmm --> HH:MM:SS.mmm`) with safe tag stripping.
- **Plain Text**: Unsynchronized line splitting.
