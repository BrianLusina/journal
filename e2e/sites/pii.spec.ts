import { findForbidden, findPii, PLACEHOLDER_RULES } from '@brianlusina/guards';
import { bypassHeadersFor } from '../lib/env';
import { requireDenylist, sitemapPaths } from '../lib/pages';
import { expect, isProductionHost, test } from './fixtures';

// Findings carry a rule and an offset, never the matched text, so a failure never prints PII.
const denylist = requireDenylist(process.env);

function headersFor(url: string, baseURL: string, site: string) {
  const bypass = bypassHeadersFor(url, baseURL, process.env.VERCEL_AUTOMATION_BYPASS_SECRET);
  // Production refuses the cookie, so it only goes to the hosts that honour it.
  return isProductionHost(baseURL) ? bypass : { ...bypass, cookie: `site=${site}` };
}

function visibleRules(text: string) {
  return [...findPii(text, denylist), ...findForbidden(text, PLACEHOLDER_RULES)].map(f => f.rule);
}

async function scanPage(page: import('@playwright/test').Page, path: string) {
  await page.goto(path);
  const text = await page.locator('body').innerText();
  const html = await page.content();
  return [
    ...visibleRules(text),
    ...findPii(html, denylist).filter(f => f.rule === 'denylist').map(f => `html ${f.rule}`),
  ].map(rule => `${path}: ${rule}`);
}

test('every page in the sitemap has no PII or placeholders', async ({ page, request, baseURL, site }) => {
  const url = new URL('/sitemap.xml', baseURL).toString();
  const response = await request.get(url, { headers: headersFor(url, baseURL!, site), maxRedirects: 0 });
  expect(response.status(), 'GET /sitemap.xml').toBe(200);
  const paths = sitemapPaths(await response.text());
  expect(paths.length, 'paths in the sitemap').toBeGreaterThan(0);

  for (const path of paths) {
    expect.soft(await scanPage(page, path)).toEqual([]);
  }
});

test.describe('the 404 page', () => {
  // A missing page answers 404, which the page-error check would report.
  test.use({ allowPageErrors: true });

  test('has no PII or placeholders', async ({ page }) => {
    expect(await scanPage(page, '/no-such-page')).toEqual([]);
  });
});

test('the contact API answers without PII or placeholders', async ({ request, baseURL, site }) => {
  test.skip(site !== 'home', 'the contact API is mounted on home only');
  const url = new URL('/api/contact', baseURL).toString();
  const response = await request.post(url, {
    headers: headersFor(url, baseURL!, site),
    data: {},
    maxRedirects: 0,
  });

  expect(visibleRules(await response.text()).map(rule => `/api/contact: ${rule}`)).toEqual([]);
});
