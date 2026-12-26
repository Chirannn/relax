import type { Config } from 'tailwindcss';
import { relaxTailwindPreset } from '../../packages/design-system/src/tailwind-preset';

const config: Config = {
  presets: [relaxTailwindPreset],
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  plugins: [],
};

export default config;
