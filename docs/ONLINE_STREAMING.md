# RELAX — Online Streaming System

- **Provider-Independent Architecture:** `@relax/provider-sdk` + FastAPI `backend/app/integrations/music_providers/` + `useStreamingStore` (`OnlineStreamingSourceAdapter`).
- **Unified Playback:** Online tracks (`sourceType: 'stream'`) and local tracks (`sourceType: 'local'`) share `PlaybackController`, `QueueManager`, `Html5AudioAdapter`, and `PlaybackHistoryManager`.
- **Live Verified Providers:** `Audius` and `Internet Archive` (open catalogs, no API key required).
- **Configured-On-Demand Providers:** `Jamendo`, `Spotify`, `Apple Music` (marked `configuration_required` until credentials are added to `.env`).
