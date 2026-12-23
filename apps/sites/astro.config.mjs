import { createRequire } from 'node:module';
import { defineConfig, fontProviders } from 'astro/config';
import react from '@astrojs/react';
import vercel from '@astrojs/vercel';
import sentry from '@sentry/astro/integration';

// The adapter seam: the only line that names the host. A Node build for Docker swaps this for
// @astrojs/node (#928, spec section 8); add it when there's a need.
const adapter = vercel();

// sanitize-html (@brianlusina/cms/projects) is CommonJS and require()s htmlparser2 12, which is ES
// modules only. Node allows that from 22.12, but Vercel's runtime doesn't (ERR_REQUIRE_ESM: every
// home page was a 500 there). Bundled, the require becomes an import. Bundled CommonJS still
// require()s whatever stays external, and Vercel's file tracing doesn't follow those, so the whole
// tree is bundled: a new dependency of sanitize-html means adding it here.
const SANITIZE_HTML_TREE = [
  'sanitize-html',
  'htmlparser2',
  'domhandler',
  'domutils',
  'dom-serializer',
  'domelementtype',
  'entities',
  'escape-string-regexp',
  'is-plain-object',
  'launder',
  'dayjs',
  'parse-srcset',
  'postcss',
  'nanoid',
  'picocolors',
  'source-map-js',
];

// Sentry loads sentry.client.config.ts and sentry.server.config.ts, which stay off without
// PUBLIC_SENTRY_DSN, and adds its own middleware before src/middleware.ts. It uploads source maps
// with SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT from the environment. Without the token,
// nothing is uploaded, so the debug IDs that match maps to files aren't added to every chunk either.
// Builds send Sentry no telemetry.
const sentryBuildOptions = {
  telemetry: false,
  ...(process.env.SENTRY_AUTH_TOKEN ? {} : { sourcemaps: { upload: false, injectDebugIds: false } }),
};

// The local provider, given each weight's Latin file: Node resolves the package wherever the workspace
// hoisted it. The npm provider looks only in apps/sites/node_modules, so it finds nothing here.
const require = createRequire(import.meta.url);
const fontsourceFamily = (name, id, weights, fallbacks) => ({
  name,
  cssVariable: `--font-${id}`,
  provider: fontProviders.local(),
  fallbacks,
  options: {
    variants: weights.map(weight => ({
      weight,
      style: 'normal',
      src: [require.resolve(`@fontsource/${id}/files/${id}-latin-${weight}-normal.woff2`)],
    })),
  },
});

// Server-rendered, with no ISR: ISR caches by path, and home and folio share paths across their
// hostnames (see "apps/sites" in docs/ARCHITECTURE.md).
export default defineConfig({
  output: 'server',
  // Self-hosted from the @fontsource packages, so builds and pages don't depend on a font CDN. Each
  // family gets a fallback sized to its metrics, so swapping the font in doesn't move the page:
  // Google Fonts with display=swap put folio's Lighthouse CLS at 0.22.
  fonts: [
    fontsourceFamily('Inter', 'inter', [400, 500, 600, 700], ['system-ui', 'sans-serif']),
    fontsourceFamily('Merriweather', 'merriweather', [400, 700], ['Georgia', 'serif']),
  ],
  adapter,
  integrations: [react(), sentry(sentryBuildOptions)],
  // The dev toolbar's module only exists under `astro dev`; off, so local E2E runs see a clean console.
  devToolbar: { enabled: false },
  vite: {
    plugins: [
      {
        // Astro's runtime is bundled into dist/server, so an import it leaves external is resolved
        // from there, up to the repo root, where the blog's older versions are hoisted (cookie 0.4,
        // which lacks parseCookie, so every request was a 500 on Vercel). Bundling them pins
        // Astro's own versions. Builds only: `astro dev` loads modules as ES modules, and picomatch
        // is CommonJS, so bundling it there fails with "require is not defined".
        name: 'sites:bundle-astro-runtime-deps',
        config: (_, { command }) =>
          command === 'build' ? { ssr: { noExternal: ['cookie', 'picomatch', ...SANITIZE_HTML_TREE] } } : undefined,
      },
    ],
  },
});
