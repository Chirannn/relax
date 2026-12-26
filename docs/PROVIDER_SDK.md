# RELAX — Provider SDK (`@relax/provider-sdk`)

- `MusicProviderAdapter`: Standard interface (`searchTracks`, `getTrack`, `getArtist`, `getAlbum`, `getPlaylist`, `getStreamUrl`, `checkHealth`).
- `ProviderRegistry`: Manages enabled status, capabilities, and health reports per provider.
- `MultiProviderSearchAggregator`: Executes concurrent searches with ISRC deduplication and partial-failure tolerance.
