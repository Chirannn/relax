# RELAX — Monochrome Artwork System

## Principles
1. **Non-Destructive Presentation:** Original artwork files and embedded audio metadata are never modified. Presentation components apply CSS grayscale (`grayscale contrast-[1.06]` / `.relax-monochrome-media`).
2. **Lazy Loading & Placeholders:** Images default to `loading="lazy"` and `decoding="async"`, displaying a monochrome `Skeleton` until loaded.
3. **Resilient Fallbacks:** Missing or failed URLs render a domain-appropriate monochrome icon (`Disc3`, `User`, `ListMusic`, `Mic`).
4. **In-Memory Cache (`artworkCache.ts`):** Tracks loaded and failed URLs to avoid redundant skeleton flashes or repeated failed requests across views.

## Components
- `MonochromeArtwork` (supports `square`, `portrait`, `landscape`, `wide` aspect ratios and `none`/`sm`/`full` rounding)
- `AlbumArtwork`
- `ArtistArtwork`
- `PlaylistArtwork`
- `PodcastArtwork`
