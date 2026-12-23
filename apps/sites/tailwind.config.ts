import type { Config } from 'tailwindcss';
import typography from '@tailwindcss/typography';
import preset, { uiContent } from '@brianlusina/ui/tailwind-preset';

export default {
  presets: [preset],
  content: ['./src/**/*.{astro,ts,tsx}', ...uiContent],
  // The self-hosted fonts from astro.config.mjs: each variable names the font, its sized fallback and
  // the generic stack. The blog keeps the preset's names until it adopts these.
  theme: { extend: { fontFamily: { sans: ['var(--font-inter)'], serif: ['var(--font-merriweather)'] } } },
  // `prose` styles Markdown rendered to HTML, such as a project's write-up.
  plugins: [typography],
} satisfies Config;
