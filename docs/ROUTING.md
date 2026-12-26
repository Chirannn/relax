# RELAX — Routing

All routes are rendered inside `AppShell` (`apps/web/src/App.tsx`):

| Path | Page | Purpose |
| --- | --- | --- |
| `/` | `HomePage` | Personalized greeting, quick access, home sections |
| `/explore` | `ExplorePage` | Trending, new releases, genres/moods, regional discovery |
| `/search` | `SearchPage` | Global search (`?q=`), recent searches, category tabs |
| `/library` | `LibraryPage` | Library overview (defaults to Liked Songs) |
| `/library/:section` | `LibraryPage` | `liked`, `recent`, `albums`, `artists`, `playlists`, `local`, `downloaded` |
| `/album/:id` | `AlbumPage` | Album details, tracklist, play/shuffle/save actions |
| `/artist/:id` | `ArtistPage` | Artist poster, bio, follow, discography, related artists |
| `/playlist/:id` | `PlaylistPage` | Playlist cover, owner, tracks, play/shuffle |
| `/settings` | `SettingsPage` | Account, Playback, Audio, Appearance, Notifications, Privacy, Devices, About RELAX |
| `*` | `NotFoundPage` | Monochrome 404 fallback |
