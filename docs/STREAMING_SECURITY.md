# RELAX — Streaming Security, Privacy & Licensing

- **No Hardcoded Secrets:** Provider credentials are loaded from environment variables (`.env`) and never exposed to the frontend bundle.
- **No DRM Bypass or Scraping:** Only official public/authorized APIs are used.
- **No Unauthorized Caching:** Temporary stream URLs are resolved on demand and never persisted as permanent offline downloads.
- **MusicBrainz / Cover Art Archive:** Metadata/artwork enrichment only — never treated as audio streaming sources.
