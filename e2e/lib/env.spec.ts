import { test, expect } from '@playwright/test';
import { resolveBaseURL, bypassHeadersFor, expectedAnalytics, isVercelInsights, isSentryIngest } from './env';

test('resolveBaseURL trims and drops the trailing slash', () => {
  expect(resolveBaseURL({ E2E_BASE_URL: ' https://x.vercel.app/ ' })).toBe('https://x.vercel.app');
  expect(resolveBaseURL({})).toBeUndefined();
  expect(resolveBaseURL({ E2E_BASE_URL: '' })).toBeUndefined();
});

test('bypassHeadersFor only targets the base origin', () => {
  const base = 'https://x.vercel.app';
  // Only the bypass header: x-vercel-set-bypass-cookie makes Vercel answer with a 307 to set a
  // cookie, which the reachability check would see instead of the page.
  expect(bypassHeadersFor('https://x.vercel.app/api/notion/posts', base, 's3cret')).toEqual({
    'x-vercel-protection-bypass': 's3cret',
  });
  expect(bypassHeadersFor('https://images.ctfassets.net/a.jpg', base, 's3cret')).toEqual({});
  expect(bypassHeadersFor('https://x.vercel.app.evil.com/', base, 's3cret')).toEqual({});
  expect(bypassHeadersFor('https://x.vercel.app/', base, undefined)).toEqual({});
  expect(bypassHeadersFor('https://x.vercel.app/', base, '')).toEqual({});
});

test('expectedAnalytics reads E2E_EXPECT_ANALYTICS, and rejects anything but on or off', () => {
  expect(expectedAnalytics({ E2E_EXPECT_ANALYTICS: 'on' })).toBe(true);
  expect(expectedAnalytics({ E2E_EXPECT_ANALYTICS: ' OFF ' })).toBe(false);
  expect(expectedAnalytics({})).toBeUndefined();
  expect(expectedAnalytics({ E2E_EXPECT_ANALYTICS: '' })).toBeUndefined();
  expect(() => expectedAnalytics({ E2E_EXPECT_ANALYTICS: 'yes' })).toThrow('E2E_EXPECT_ANALYTICS');
});

test('isVercelInsights spots Web Analytics requests, so test runs are not counted as visits', () => {
  expect(isVercelInsights('https://brianlusina.com/_vercel/insights/script.js')).toBe(true);
  expect(isVercelInsights('https://folio.brianlusina.com/_vercel/insights/view')).toBe(true);
  expect(isVercelInsights('https://brianlusina.com/insights')).toBe(false);
  expect(isVercelInsights('https://brianlusina.com/_vercel/image?url=x')).toBe(false);
});

test('isSentryIngest spots requests to a Sentry DSN host, so test runs send no events', () => {
  expect(isSentryIngest('https://o1.ingest.sentry.io/api/2/envelope/')).toBe(true);
  expect(isSentryIngest('https://o1.ingest.us.sentry.io/api/2/envelope/')).toBe(true);
  expect(isSentryIngest('https://o1.ingest.de.sentry.io/api/2/envelope/')).toBe(true);
  expect(isSentryIngest('https://sentry.io/organizations/x/')).toBe(false);
  expect(isSentryIngest('https://ingest.sentry.io.example.net/api')).toBe(false);
  expect(isSentryIngest('not a url')).toBe(false);
});
