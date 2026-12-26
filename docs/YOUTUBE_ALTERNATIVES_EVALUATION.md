# Evaluation of Zero-Cost YouTube Alternatives

## 1. Unofficial Alternatives Evaluated (`ytmusicapi` & `YouTube.js` / Innertube)
- **`ytmusicapi` (Python)** and **`YouTube.js` (TypeScript)**:
  - **How they work**: Reverse-engineer YouTube/YouTube Music's private web InnerTube endpoints without an official developer key.
  - **Reliability**: Fragile against upstream YouTube frontend/API signature changes, PO-token checks, and IP-based bot/CAPTCHA challenges.
  - **Authorization & Policy Limitations**: Not officially authorized by Google; `YouTube.js` stream URL extraction or unbranded playback conflicts with YouTube Terms of Service and Google API Services policies.
  - **Decision**: **Not adopted** for audio stream extraction or scraping.

## 2. Adopted Zero-Cost, Policy-Compliant Architecture
RELAX implements **Zero-Credential Mode** using only official, unauthenticated public YouTube endpoints plus optional free YouTube Data API v3:
1. **Official YouTube oEmbed (`https://www.youtube.com/oembed`)**: Zero-key metadata retrieval for any pasted `youtube.com`, `youtu.be`, or `music.youtube.com` song URL.
2. **Official YouTube IFrame Player (`https://www.youtube.com/embed/...`)**: Eligible playback preserving player visibility, YouTube branding, ads, and creator restrictions.
3. **Official Channel Atom Feeds (`https://www.youtube.com/feeds/videos.xml?channel_id=...`)**: Zero-key new-upload discovery from official artist/record-label channels.
4. **YouTube Music Search Links**: Direct `music.youtube.com/search?q=...` links when no API key is configured.
5. **Optional Free YouTube Data API v3 (`YOUTUBE_API_KEY`)**: Enables live in-app search & pagination within Google's free daily quota (10,000 units/day).
