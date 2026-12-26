# RELAX — Unified Library System (`useLibraryStore` & `/api/v1/library`)

- **Unified Collections:** Liked Songs, Saved Albums, Followed Artists, Mixed-Source Playlists, Smart Playlists, Custom Collection Folders, Recently Played, and Local Music.
- **Offline-First:** Device-local library state persists in `localStorage` (`relax.library.v1`) and IndexedDB (`relax_local_music_v1`) without requiring backend connectivity.
- **Events:** Typed `LibraryEventType` emitter (`TRACK_LIKED`, `PLAYLIST_CREATED`, `PLAYLIST_REORDERED`, etc.).
