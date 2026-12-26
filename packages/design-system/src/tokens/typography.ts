export interface TypographyToken {
  fontSize: string;
  lineHeight: string;
  fontWeight: string;
  letterSpacing: string;
}

export const FONT_FAMILIES = {
  sans: [
    'Inter',
    'ui-sans-serif',
    'system-ui',
    '-apple-system',
    'BlinkMacSystemFont',
    'Segoe UI',
    'Roboto',
    'sans-serif',
  ],
  mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
} as const;

export const TYPOGRAPHY_TOKENS: Record<
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bodyLarge'
  | 'body'
  | 'bodySmall'
  | 'caption'
  | 'label'
  | 'metadata',
  TypographyToken
> = {
  display: {
    fontSize: 'clamp(2rem, 4vw, 3.25rem)',
    lineHeight: '1.08',
    fontWeight: '700',
    letterSpacing: '-0.03em',
  },
  h1: {
    fontSize: 'clamp(1.5rem, 2.5vw, 2.25rem)',
    lineHeight: '1.15',
    fontWeight: '700',
    letterSpacing: '-0.025em',
  },
  h2: {
    fontSize: 'clamp(1.25rem, 2vw, 1.5rem)',
    lineHeight: '1.25',
    fontWeight: '600',
    letterSpacing: '-0.02em',
  },
  h3: {
    fontSize: '1.125rem',
    lineHeight: '1.35',
    fontWeight: '600',
    letterSpacing: '-0.015em',
  },
  bodyLarge: {
    fontSize: '1rem',
    lineHeight: '1.5',
    fontWeight: '400',
    letterSpacing: '-0.005em',
  },
  body: {
    fontSize: '0.875rem',
    lineHeight: '1.5',
    fontWeight: '400',
    letterSpacing: '0em',
  },
  bodySmall: {
    fontSize: '0.8125rem',
    lineHeight: '1.45',
    fontWeight: '400',
    letterSpacing: '0em',
  },
  caption: {
    fontSize: '0.75rem',
    lineHeight: '1.4',
    fontWeight: '400',
    letterSpacing: '0.01em',
  },
  label: {
    fontSize: '0.75rem',
    lineHeight: '1.2',
    fontWeight: '600',
    letterSpacing: '0.06em',
  },
  metadata: {
    fontSize: '0.6875rem',
    lineHeight: '1.3',
    fontWeight: '500',
    letterSpacing: '0.02em',
  },
};
