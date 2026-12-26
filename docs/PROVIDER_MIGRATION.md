# Spotify & YouTube Provider Migration

## Removed Online Music Providers
- **Removed from `ProviderRegistryService` & `DiscoveryService`**: `audius`, `internet_archive`, `jamendo`, and `apple_music` placeholder.
- **Preserved**: User-owned Local Music (`@relax/local-music`), Podcasts, and Audiobooks remain intact.

## Active Authorized Online Music Providers
1. **Spotify** (`backend/app/integrations/music_providers/spotify.py`, `/api/v1/spotify/*`):
   - Requires `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REDIRECT_URI`.
   - Supports OAuth 2.0 PKCE, paginated catalog search, regional New Releases, Followed Artist releases, and official Web Playback SDK / preview / `open.spotify.com` links.
2. **YouTube** (`backend/app/integrations/music_providers/youtube.py`, `/api/v1/youtube/*`):
   - Requires `YOUTUBE_API_KEY` (YouTube Data API v3).
   - Filters `videoCategoryId=10` (Music), prioritizes official artist/label channels, checks `embeddable` & `regionRestriction`, and plays via the official YouTube IFrame Player (`YouTubeEmbedPlayer.tsx`) with no raw audio extraction.
