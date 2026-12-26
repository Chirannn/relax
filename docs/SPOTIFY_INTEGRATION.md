# Spotify Catalog Expansion & Automatic New Releases (v1.1.0)

## Root Cause of Previous Limited Catalogue
1. `ProviderRegistryService` previously exposed `"spotify"` only as a static, disabled placeholder (`enabled=False`, `status="configuration_required"`).
2. `/api/v1/streaming/search` lacked `offset` pagination.
3. No Spotify OAuth 2.0 PKCE flow, dynamic `/browse/new-releases`, followed-artist release tracking, or market-filtered catalog search existed.

## Implemented Capabilities
- **OAuth 2.0 PKCE & Client Credentials** (`backend/app/integrations/music_providers/spotify.py` & `backend/app/api/v1/spotify.py`):
  - `POST /api/v1/spotify/oauth/start` (PKCE S256)
  - `POST /api/v1/spotify/oauth/callback` (detects `subscriptionTier`: `premium` vs `free`)
  - `POST /api/v1/spotify/oauth/refresh` & `/disconnect`
- **Dynamic Catalogue & Pagination**:
  - `GET /api/v1/spotify/search` (`q`, `types`, `market`, `limit`, `offset`, `total`, `hasMore`)
  - `GET /api/v1/spotify/new-releases` (rate-limit-aware 300s cache + `refresh=true`, release edition classification: `original`, `remaster`, `reissue`, `deluxe`, `compilation`)
  - `GET /api/v1/spotify/followed-releases`
  - `GET /api/v1/spotify/artists/{artist_id}/discography` & `/albums/{album_id}/tracks`
- **Compliance & Restrictions**:
  - Client secrets stay strictly on the backend.
  - Offline local downloads of Spotify tracks remain disabled (`supportsOfflineDownload=False`).
  - Full-track Web Playback SDK streaming requires an authenticated Spotify Premium account; unauthenticated/free sessions receive 30s previews where Spotify provides `preview_url`, or an explicit `unavailable` status.
