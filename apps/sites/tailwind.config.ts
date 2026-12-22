import type { Config } from 'tailwindcss';
import typography from '@tailwindcss/typography';
import preset, { uiContent } from '@brianlusina/ui/tailwind-preset';

export default {
  presets: [preset],
  content: ['./src/**/*.{astro,ts,tsx}', ...uiContent],
  // `prose` styles Markdown rendered to HTML, such as a project's write-up.
  plugins: [typography],
} satisfies Config;
