export const MOTION_TOKENS = {
  durationFast: '120ms',
  durationNormal: '200ms',
  durationSlow: '300ms',
  easingStandard: 'cubic-bezier(0.2, 0, 0, 1)',
  easingDecelerate: 'cubic-bezier(0, 0, 0.2, 1)',
} as const;

export const BREAKPOINTS = {
  mobileNarrow: '360px',
  mobile: '480px',
  tablet: '768px',
  desktop: '1024px',
  desktopWide: '1280px',
} as const;
