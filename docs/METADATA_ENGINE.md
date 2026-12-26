# RELAX — Metadata & Artwork Extraction Engine

- **Supported Embedded Formats:** ID3v2 (`TIT2`, `TPE1`, `TPE2`, `TALB`, `TCON`, `TYER`/`TDRC`, `TRCK`, `TPOS`, `TCOM`, `APIC`), FLAC (`STREAMINFO`, `VORBIS_COMMENT`, `PICTURE`), WAV (`fmt `, `data` duration).
- **Safety:** Bounds-checked binary parsing, 4 MB artwork cap, filename fallback when tags are missing, never fabricates artist/album/year.
- **Presentation:** Artwork is displayed in non-destructive grayscale via `@relax/ui`'s `MonochromeArtwork` system.
