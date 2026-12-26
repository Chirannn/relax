# RELAX — Lyrics Provider SDK

`backend/app/modules/lyrics/providers.py` defines the standardized provider contract (`ProviderLyricsResult`) and implements **LRCLIB** (`https://lrclib.net/api/get` and `/api/search`).

- **LRCLIB**: Active, unauthenticated, returns synced LRC and plain lyrics with attribution (`Lyrics provided by LRCLIB (lrclib.net)`).
- **Musixmatch**: Declared as `unconfigured` (requires commercial API key; never bypassed or scraped).
