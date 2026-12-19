import { bypassHeadersFor } from '../lib/env';
import { test, expect, isProductionHost } from '../sites/fixtures';

// The endpoint lives on home only (src/pages/home/api), so this runs in the home project alone.
test('refuses revalidation without the secret', async ({ request, baseURL }) => {
  const url = new URL('/api/revalidate', baseURL);
  // Outside production a host serves the site the override names; production serves its own.
  if (!isProductionHost(baseURL!)) url.searchParams.set('site', 'home');
  const response = await request.post(url.toString(), {
    data: { source: 'sanity', type: 'blogPost' },
    headers: bypassHeadersFor(url.toString(), baseURL!, process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
    // Playwright copies headers onto redirects, so a redirect elsewhere would carry the secret.
    maxRedirects: 0,
  });

  // 503 where the deployment has no REVALIDATE_SECRET (local runs), 401 where it has one.
  expect([401, 503]).toContain(response.status());
  expect(response.headers()['cache-control']).toBe('private, no-store');
});
