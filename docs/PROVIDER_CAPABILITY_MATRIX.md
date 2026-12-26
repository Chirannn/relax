# RELAX — Provider Configuration & Capability Matrix

| Provider | Type | Auth Required | Search | Streaming | Status (Default) |
| --- | --- | --- | --- | --- | --- |
| Audius | `open_catalog` | No | Yes | Yes (Full) | `connected` |
| Internet Archive | `open_catalog` | No | Yes | Yes (Full) | `connected` |
| Jamendo | `open_catalog` | `JAMENDO_CLIENT_ID` | Yes | Yes | `configuration_required` |
| Spotify | `licensed_oauth` | OAuth 2.0 PKCE + Premium SDK | Yes | Gated | `configuration_required` |
| Apple Music | `licensed_oauth` | MusicKit Developer Token | Yes | Gated | `configuration_required` |
