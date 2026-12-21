import type { Config } from 'tailwindcss';
import preset, { uiContent } from '@journal/ui/tailwind-preset';

export default {
  presets: [preset],
  content: ['./src/**/*.{astro,ts,tsx}', ...uiContent],
} satisfies Config;
