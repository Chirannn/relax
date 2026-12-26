import { MONOCHROME_PALETTE } from './tokens/colors';
import { FONT_FAMILIES } from './tokens/typography';

export const relaxTailwindPreset = {
  theme: {
    extend: {
      colors: {
        relax: {
          bg: MONOCHROME_PALETTE.bgPrimary,
          'bg-secondary': MONOCHROME_PALETTE.bgSecondary,
          surface: MONOCHROME_PALETTE.surfaceElevated,
          hover: MONOCHROME_PALETTE.bgHover,
          border: MONOCHROME_PALETTE.border,
          'border-secondary': MONOCHROME_PALETTE.borderSecondary,
          text: MONOCHROME_PALETTE.textPrimary,
          'text-secondary': MONOCHROME_PALETTE.textSecondary,
          'text-muted': MONOCHROME_PALETTE.textMuted,
          'text-disabled': MONOCHROME_PALETTE.textDisabled,
        },
      },
      fontFamily: {
        sans: [...FONT_FAMILIES.sans],
        mono: [...FONT_FAMILIES.mono],
      },
    },
  },
};
