# RELAX — Local Lyrics Editor

`LyricsEditorModal.tsx` provides non-destructive editing for local/user-owned lyrics:
- Stamp current playback time (`[mm:ss.xx]`).
- Undo/Redo edit history.
- Save to device-local storage (`relax.lyrics.custom.v1.<trackId>`).
- Export `.lrc` files (disabled for protected provider lyrics).
