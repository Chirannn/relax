# RELAX — Player Interface Contract (Phase 03 -> Phase 04)

## Persistent Shell (`PlayerBar.tsx`)
- Always mounted below `<main>` across all routes.
- **Desktop/Tablet:** Track summary (`AlbumCover`, title, artist), `PlaybackControl`, `ProgressControl`, `VolumeControl`, Queue toggle, Full Player button.
- **Mobile:** Compact `MiniPlayer` (or ready bar when no track is loaded) above `MobileNavigation`.

## Full Player (`FullPlayerModal.tsx`) & Queue (`QueueDrawer.tsx`)
- **Full Player:** Large `AlbumArtwork`, track metadata, `ProgressControl`, `PlaybackControl`, `VolumeControl`, Queue trigger, and Lyrics entry point (gated on Phase 12).
- **Queue Drawer:** Displays `currentTrack` and upcoming `queue` items with reorder (`moveQueueItem`), remove (`removeFromQueue`), and clear (`clearQueue`) actions.

## Phase 04 Prerequisites
- Connect `usePlayerShellStore` actions (`selectTrack`, `togglePlayPause`, `seek`, `setVolume`, `nextTrack`, `previousTrack`) to the `@relax/audio-engine` HTML5/Web Audio implementation and `@relax/player-core` `TrackResolver`.
