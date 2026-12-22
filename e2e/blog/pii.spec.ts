import { findPii, parseDenylist } from '@brianlusina/guards';
import baseline from '../baseline/blog-articles.json';
import { test, expect } from '../fixtures';
import { bypassHeadersFor } from '../lib/env';
import { requireDenylist } from '../lib/pages';
import { STATIC_ROUTES } from './routes.data';

// PII and denylist checks only: the placeholder rule applies to apps/sites. Findings carry a rule
// and an offset, never the matched text, so a failure never prints PII.
// The denylist is read inside each test, not at load: a missing one in CI must fail only these tests.
// The patterns run even without it, and the missing denylist fails the test only once they pass.
const SOURCES = ['contentful', 'notion', 'sanity'] as const;
const pagePaths = [...STATIC_ROUTES, ...baseline.map(article => article.path)];

// The report is a public artifact: no failure screenshot, and the page is blanked before asserting,
// so neither a screenshot nor the error context's page snapshot can hold what was found.
// Page errors are recorded without their messages, which could quote what the page showed.
test.use({ screenshot: 'off', redactPageErrors: true });

for (const path of pagePaths) {
  test(`${path} has no PII`, async ({ page }) => {
    const denylist = parseDenylist(process.env.PII_DENYLIST);
    let rules: string[];
    try {
      // Bounded below the 30 s test timeout, so a hung page fails here and the finally still blanks it.
      await page.goto(path, { waitUntil: 'networkidle', timeout: 20_000 });
      // An article shows a loader until its CMS call returns: scan the article, not the loader.
      if (path.startsWith('/article/')) await expect(page.locator('article').first()).toBeVisible();
      const text = await page.locator('body').innerText();
      const html = await page.content();
      rules = [
        ...findPii(text, denylist).map(f => f.rule),
        ...findPii(html, denylist).filter(f => f.rule === 'denylist').map(f => `html ${f.rule}`),
      ];
    } finally {
      // Blank the page even when a wait above fails, before Playwright records the failure.
      await page.goto('about:blank');
    }

    expect(rules.map(rule => `${path}: ${rule}`)).toEqual([]);
    requireDenylist(process.env);
  });
}

for (const source of SOURCES) {
  test(`GET /api/${source}/posts has no PII`, async ({ request, baseURL }) => {
    const denylist = parseDenylist(process.env.PII_DENYLIST);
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
    requireDenylist(process.env);
  });
}
