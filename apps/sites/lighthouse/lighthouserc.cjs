// Lighthouse CI for one apps/sites site on a deployment (.github/workflows/lighthouse.yml).
// Run from this directory: LHCI resolves puppeteerScript and the output against the working directory.
// LHCI_URL is the deployment, LHCI_SITE home or folio, LHCI_BYPASS the Vercel bypass secret (optional).
module.exports = {
  ci: {
    collect: {
      url: [process.env.LHCI_URL],
      numberOfRuns: 3,
      puppeteerScript: './login.cjs',
      // Audit runs are not visits: keep their errors and Web Vitals out of Sentry (o<org>.ingest[.<region>].sentry.io).
      settings: { disableStorageReset: true, blockedUrlPatterns: ['*.ingest.sentry.io/*', '*.ingest.*.sentry.io/*'] },
      // disableStorageReset also keeps the HTTP cache, which would make runs 2 and 3 warm. No disk
      // cache keeps every run cold while the cookies from login.cjs survive.
      puppeteerLaunchOptions: { args: ['--disk-cache-size=1'] },
    },
    assert: {
      assertions: {
        'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median' }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median' }],
        // Placeholders, not budgets: at 0 they always warn, so the CI log prints the measured JS and CSS
        // sizes. The budgets replace them once a green run with Sentry on Preview sets them (#941).
        'resource-summary:script:size': ['warn', { maxNumericValue: 0, aggregationMethod: 'median' }],
        'resource-summary:stylesheet:size': ['warn', { maxNumericValue: 0, aggregationMethod: 'median' }],
      },
    },
    upload: { target: 'filesystem', outputDir: './.lighthouseci' },
  },
};
