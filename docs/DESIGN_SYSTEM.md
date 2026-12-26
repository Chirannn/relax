# RELAX — Design System

## 1. Strict Monochrome Identity
RELAX uses a strict black-and-white monochrome palette defined in `packages/design-system/src/tokens/colors.ts` and `packages/design-system/src/styles/theme.css`.

| Token | Hex | Usage |
| --- | --- | --- |
| `bgPrimary` | `#000000` | Primary application canvas |
| `bgSecondary` | `#101010` | Panels, inputs, secondary surfaces |
| `surfaceElevated` | `#191919` | Cards, menus, active states |
| `bgHover` | `#222222` | Interactive hover surfaces |
| `border` | `#292929` | Primary structural dividers |
| `borderSecondary` | `#383838` | Highlighted/active borders |
| `textPrimary` | `#FFFFFF` | Primary headings, active labels |
| `textSecondary` | `#A0A0A0` | Artist names, descriptions |
| `textMuted` | `#686868` | Timestamps, secondary metadata |
| `textDisabled` | `#505050` | Disabled controls |

## 2. Typography
Defined in `packages/design-system/src/tokens/typography.ts` (`TYPOGRAPHY_TOKENS`):
- **Scale:** `display`, `h1`, `h2`, `h3`, `bodyLarge`, `body`, `bodySmall`, `caption`, `label`, `metadata`.
- **Fonts:** `Inter` with system sans-serif fallback; `JetBrains Mono` for monospace metadata.

## 3. Spacing, Motion & Accessibility
- **Spacing & Layout (`spacing.ts`):** `sidebarWidth: 240px`, `topNavHeight: 64px`, `miniPlayerHeight: 80px`, `touchTargetMin: 44px`.
- **Motion (`motion.ts`):** `120ms`–`300ms` transitions; `prefers-reduced-motion: reduce` disables animations globally in `theme.css`.
- **Focus:** `.relax-focus-ring` applies a high-contrast `2px solid #FFFFFF` outline on `:focus-visible`.
