import { test, expect } from '../fixtures';
import { bypassHeadersFor } from '../lib/env';

test('refuses revalidation without the secret', async ({ request, baseURL }) => {
  const url = new URL('/api/revalidate', baseURL).toString();
  const response = await request.post(url, {
    data: { source: 'sanity', type: 'blogPost' },
    headers: bypassHeadersFor(url, baseURL!, process.env.VERCEL_AUTOMATION_BYPASS_SECRET),
    // Playwright copies headers onto redirects, so a redirect elsewhere would carry the secret.
    maxRedirects: 0,
  });

  // 503 where the deployment has no REVALIDATE_SECRET, 401 where it has one.
  expect([401, 503]).toContain(response.status());
  expect(response.headers()['cache-control']).toBe('private, no-store');
});
