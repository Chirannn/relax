/**
 * RELAX Monochrome Color System
 * Strict black-and-white palette. No chromatic accents.
 */
export const MONOCHROME_PALETTE = {
  bgPrimary: '#000000',
  bgSecondary: '#101010',
  surfaceElevated: '#191919',
  bgHover: '#222222',
  border: '#292929',
  borderSecondary: '#383838',
  textPrimary: '#FFFFFF',
  textSecondary: '#A0A0A0',
  textMuted: '#686868',
  textDisabled: '#505050',
  activeSurface: '#2C2C2C',
  focusRing: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.8)',
} as const;

export type MonochromePaletteKey = keyof typeof MONOCHROME_PALETTE;
