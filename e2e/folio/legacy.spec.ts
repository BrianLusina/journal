import { test, expect } from '../sites/fixtures';
import { bypassHeadersFor } from '../lib/env';

test.use({ site: 'folio' });

// Request-level only: the redirects come from the middleware, so no CMS content is needed.
test.describe('folio old URLs', () => {
  const redirects = [
    ['/projects/oss', '/?kind=oss'],
    ['/projects/work', '/?kind=work'],
    ['/projects/oss/journal', '/projects/journal'],
    ['/projects/work/journal', '/projects/journal'],
    ['/projects/oss/Journal?owner=BrianLusina', '/projects/journal'],
  ];

  for (const [from, to] of redirects) {
    test(`redirects ${from} to ${to}`, async ({ request, baseURL }) => {
      const url = new URL(from, baseURL).toString();
      const response = await request.get(url, {
        headers: { ...bypassHeadersFor(url, baseURL!, process.env.VERCEL_AUTOMATION_BYPASS_SECRET), cookie: 'site=folio' },
        maxRedirects: 0,
      });

      expect(response.status()).toBe(301);
      expect(response.headers().location).toBe(to);
    });
  }
});
