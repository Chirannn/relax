# RELAX — Smart Playlists

Rule-based automatic playlists evaluated from real library metadata (`apps/web/src/services/smartPlaylists.ts`):
- **Local Music Only** (`sourceType == local`)
- **Online Liked Mix** (`sourceType == stream AND liked == true`)
- **High-Quality Audio** (`audioFormat IN (flac, wav, alac, aiff)`)
