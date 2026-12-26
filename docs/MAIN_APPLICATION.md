# RELAX — Main Application Interface

## Architecture
- **Shell (`apps/web/src/components/shell/AppShell.tsx`):** Persistent desktop collapsible sidebar, `TopNavigation` with quick search and backend health badge, scrollable `<main>` wrapped in `ErrorBoundary`, persistent `PlayerBar`, mobile `MiniPlayer` + `MobileNavigation`, `NavigationDrawer`, `FullPlayerModal`, and `QueueDrawer`.
- **State (`apps/web/src/store/`):**
  - `useAppShellStore.ts` — Sidebar collapse, mobile drawer, backend health, search history, library view/sort preferences, saved/followed IDs.
  - `usePlayerShellStore.ts` — Player UI & queue contract (`currentTrack`, `queue`, `history`, `shuffle`, `repeatMode`, `volume`, `isMuted`, `isFullPlayerOpen`, `isQueueOpen`).
- **Catalog Service (`apps/web/src/services/catalogService.ts`):** Interfaces with `@relax/api-client` for `/api/v1/health` and provides honest empty/unavailable states until Phase 05 (Local Music) and Phase 06 (Online Streaming).
