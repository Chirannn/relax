# RELAX — Responsive Design

## Breakpoints (`packages/design-system/src/tokens/motion.ts`)
- `mobileNarrow`: `360px`
- `mobile`: `480px`
- `tablet`: `768px`
- `desktop`: `1024px`
- `desktopWide`: `1280px`

## Layout Adaptation Rules
- **Desktop (`>= 1024px`):** Persistent sidebar (`SidebarItem`), `TopNavigation` with centered search slot, multi-column `Grid` (3–6 columns).
- **Tablet (`768px–1023px`):** Collapsible `NavigationDrawer`, 2–3 column `Grid`.
- **Mobile (`< 768px`):** `MobileNavigation` bottom bar with `env(safe-area-inset-bottom)`, `MiniPlayer` above navigation, minimum `44px` touch targets, `overflow-x` prevented on containers.
