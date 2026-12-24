import { test as base, expect } from '../fixtures';
import { isSentryIngest, isVercelInsights } from '../lib/env';
import registry from '../../apps/sites/sites.config.json';

type SiteId = 'home' | 'folio';

const registeredHosts = new Set(Object.values(registry.environments).flatMap(hosts => Object.values(hosts)));

/** A preview URL serves every site, chosen by the `site` cookie; a registered host serves its own. */
export const isPreview = (baseURL: string) => !registeredHosts.has(new URL(baseURL).host);
const productionHosts = new Set(Object.values(registry.environments.production));
/** The sites decide production by host too, so only these load analytics. */
export const isProductionHost = (baseURL: string) => productionHosts.has(new URL(baseURL).host);

export const test = base.extend<{ site: SiteId }>({
  site: ['home', { option: true }],

  page: async ({ page, site, baseURL }, use) => {
    // Vercel Web Analytics counts every production page view, test runs included; keep them out. An
    // empty answer rather than an abort, which the error checks would report as a failed request.
    await page.route(url => isVercelInsights(url.toString()), route => route.fulfill({ status: 204, body: '' }));
    // Sentry would likewise count test runs as visitors' errors and Web Vitals.
    await page.route(url => isSentryIngest(url.toString()), route => route.fulfill({ status: 200, body: '' }));
    // Every host outside production honours the cookie (a registered staging or local host too);
    // production refuses it, so it is not sent there.
    if (baseURL && !isProductionHost(baseURL)) {
      await page.context().addCookies([{ name: 'site', value: site, url: baseURL }]);
    }
    await use(page);
  },
});

export { expect };
