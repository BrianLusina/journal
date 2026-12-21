import { findPii } from '@brianlusina/guards';
import baseline from '../baseline/blog-articles.json';
import { test, expect } from '../fixtures';
import { bypassHeadersFor } from '../lib/env';
import { requireDenylist } from '../lib/pages';
import { STATIC_ROUTES } from './routes.data';

// PII and denylist checks only: the placeholder rule applies to apps/sites. Findings carry a rule
// and an offset, never the matched text, so a failure never prints PII.
// The denylist is read inside each test, not at load: a missing one in CI must fail only these tests.
const SOURCES = ['contentful', 'notion', 'sanity'] as const;
const pagePaths = [...STATIC_ROUTES, ...baseline.map(article => article.path)];

for (const path of pagePaths) {
  test(`${path} has no PII`, async ({ page }) => {
    const denylist = requireDenylist(process.env);
    await page.goto(path);
    const text = await page.locator('body').innerText();
    const html = await page.content();
    const rules = [
      ...findPii(text, denylist).map(f => f.rule),
      ...findPii(html, denylist).filter(f => f.rule === 'denylist').map(f => `html ${f.rule}`),
    ];

    expect(rules.map(rule => `${path}: ${rule}`)).toEqual([]);
  });
}

for (const source of SOURCES) {
  test(`GET /api/${source}/posts has no PII`, async ({ request, baseURL }) => {
    const denylist = requireDenylist(process.env);
    const path = `/api/${source}/posts?limit=100`;
    const url = new URL(path, baseURL).toString();
    const response = await request.get(url, {
      headers: bypassHeadersFor(url, baseURL!, process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
      // Playwright copies headers onto redirects, so a redirect elsewhere would carry the secret.
      maxRedirects: 0,
    });
    // Status is api.spec.ts's concern; an unconfigured source answers a JSON error, which is scanned too.
    const rules = findPii(await response.text(), denylist).map(f => f.rule);

    expect(rules.map(rule => `${path}: ${rule}`)).toEqual([]);
  });
}
