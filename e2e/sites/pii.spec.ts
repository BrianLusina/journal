import type { Page } from '@playwright/test';
import { findForbidden, findPii, parseDenylist, PLACEHOLDER_RULES } from '@brianlusina/guards';
import { bypassHeadersFor } from '../lib/env';
import { requireDenylist, sitemapPaths } from '../lib/pages';
import { expect, isProductionHost, test } from './fixtures';

// Findings carry a rule and an offset, never the matched text, so a failure never prints PII.
// Read inside each test, not at load: a missing denylist in CI must fail only these tests, not every run that loads this file.
// The patterns run even without it, and the missing denylist fails the test only once they pass.

// The report is a public artifact: no failure screenshot, and the page is blanked before asserting,
// so neither a screenshot nor the error context's page snapshot can hold what was found.
// Page errors are recorded without their messages, which could quote what the page showed.
test.use({ screenshot: 'off', redactPageErrors: true });

function headersFor(url: string, baseURL: string, site: string) {
  const bypass = bypassHeadersFor(url, baseURL, process.env.VERCEL_AUTOMATION_BYPASS_SECRET);
  // Production refuses the cookie, so it only goes to the hosts that honour it.
  return isProductionHost(baseURL) ? bypass : { ...bypass, cookie: `site=${site}` };
}

function visibleRules(text: string, denylist: string[]) {
  return [...findPii(text, denylist), ...findForbidden(text, PLACEHOLDER_RULES)].map(f => f.rule);
}

async function scanPage(page: Page, path: string, denylist: string[]) {
  try {
    // Bounded below the per-path budget, so a hung page fails here instead of timing the test out
    // with the page still showing.
    await page.goto(path, { timeout: NAVIGATION_MS });
  } catch {
    return [`${path}: navigation failed`];
  }
  const text = await page.locator('body').innerText();
  const html = await page.content();
  return [
    ...visibleRules(text, denylist),
    ...findPii(html, denylist).filter(f => f.rule === 'denylist').map(f => `html ${f.rule}`),
  ].map(rule => `${path}: ${rule}`);
}

const SECONDS_PER_PATH = 15;
const NAVIGATION_MS = 10_000;

test('every page in the sitemap has no PII or placeholders', async ({ page, request, baseURL, site }) => {
  const denylist = parseDenylist(process.env.PII_DENYLIST);
  const url = new URL('/sitemap.xml', baseURL).toString();
  const response = await request.get(url, { headers: headersFor(url, baseURL!, site), maxRedirects: 0 });
  expect(response.status(), 'GET /sitemap.xml').toBe(200);
  const paths = sitemapPaths(await response.text());
  expect(paths.length, 'paths in the sitemap').toBeGreaterThan(0);
  test.setTimeout((paths.length + 1) * SECONDS_PER_PATH * 1000);

  const findings: string[] = [];
  try {
    for (const path of paths) findings.push(...(await scanPage(page, path, denylist)));
  } finally {
    // Blank the page even when a scan throws, before Playwright records the failure.
    await page.goto('about:blank');
  }

  expect(findings).toEqual([]);
  requireDenylist(process.env);
});

test.describe('the 404 page', () => {
  // A missing page answers 404, which the page-error check would report.
  test.use({ allowPageErrors: true });

  test('has no PII or placeholders', async ({ page }) => {
    let findings: string[];
    try {
      findings = await scanPage(page, '/no-such-page', parseDenylist(process.env.PII_DENYLIST));
    } finally {
      await page.goto('about:blank');
    }

    expect(findings).toEqual([]);
    requireDenylist(process.env);
  });
});

test('the contact API answers without PII or placeholders', async ({ request, baseURL, site }) => {
  test.skip(site !== 'home', 'the contact API is mounted on home only');
  const denylist = parseDenylist(process.env.PII_DENYLIST);
  const url = new URL('/api/contact', baseURL).toString();
  const response = await request.post(url, {
    headers: headersFor(url, baseURL!, site),
    data: {},
    maxRedirects: 0,
  });

  expect(visibleRules(await response.text(), denylist).map(rule => `/api/contact: ${rule}`)).toEqual([]);
  requireDenylist(process.env);
});
