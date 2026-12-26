# RELAX — Component Library (`@relax/ui`)

All shared components live in `packages/ui/src/components/` and are exported from `@relax/ui`.

## Basic Components
`Button`, `IconButton` (requires `aria-label`), `TextButton`, `Input`, `SearchInput`, `TextArea`, `Checkbox`, `RadioButton`, `Toggle`, `Slider`, `Select`, `Tooltip`, `Badge`, `Divider`, `Skeleton`, `Spinner`, `ProgressBar`.

## Layout & Overlay Components
`Container`, `Stack`, `Grid`, `Flex`, `Section`, `Panel`, `Modal` (`role="dialog"`, Escape-to-close), `Drawer` (`left`/`right`/`bottom`), `Popover`, `Dropdown`, `ContextMenu`, `Tabs`, `Accordion`.

## Navigation Components
`SidebarItem`, `NavigationItem`, `TopNavigation`, `MobileNavigation`, `Breadcrumb`, `NavigationDrawer`.

## Music-Specific Components
Typed against `@relax/shared-types` (`Track`, `RepeatMode`) with zero hardcoded dummy data:
`AlbumCover`, `ArtistPoster`, `PlaylistCover`, `TrackRow`, `TrackCard`, `AlbumCard`, `ArtistCard`, `PlaylistCard`, `PlaybackControl`, `ProgressControl`, `VolumeControl`, `MiniPlayer`, `QueueItem`, `AudioVisualizer`.
