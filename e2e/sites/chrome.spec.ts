import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

// Runs in both the home and folio projects, whose `use` sets the site.
const OTHER = { home: 'Folio', folio: 'Home' } as const;
const LABEL = { home: 'Home', folio: 'Folio' } as const;

test.describe('@smoke site chrome', () => {
  test('links the other sites and marks this one', async ({ page, site }) => {
    await page.goto('/');

    const nav = page.getByRole('navigation', { name: 'Sites' });
    await expect(nav.getByRole('link')).toHaveText(['Home', 'Folio', 'Blog']);
    await expect(nav.getByRole('link', { name: LABEL[site] })).toHaveAttribute('aria-current', 'true');
    await expect(nav.locator('[aria-current="true"]')).toHaveCount(1);

    // The fixture's `site` cookie would keep a registered host (local, staging) on this site; a
    // preview link sets the site itself with ?site=.
    await page.context().clearCookies({ name: 'site' });
    await nav.getByRole('link', { name: OTHER[site] }).click();
    await expect(page.getByRole('navigation', { name: 'Sites' }).getByRole('link', { name: OTHER[site] })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('keeps the chosen theme across a reload', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    // The toggle works once the header's island has hydrated, when Astro drops its `ssr` attribute.
    await expect(page.locator('astro-island[component-export="SiteHeader"]:not([ssr])')).toHaveCount(1);

    await page.getByRole('banner').getByRole('button', { name: 'Toggle theme' }).click();
    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
    await page.reload();

    await expect(page.locator('html')).toHaveClass(/\bdark\b/);
  });

  test.describe('404', () => {
    // The 404 document's status shows up as a failed resource in the console.
    test.use({ allowPageErrors: true });

    test('shows the shared 404 with a link home for an unknown path', async ({ page }) => {
      const response = await page.goto('/no-such-page');

      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Go to the home page' })).toHaveAttribute('href', '/');
      await expect(page.getByRole('navigation', { name: 'Sites' })).toBeVisible();
    });
  });

  test('serves the privacy page from the footer', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible();
  });

  for (const path of ['/', '/privacy', '/no-such-page']) {
    test.describe(`axe on ${path}`, () => {
      // The 404 document's status shows up as a failed resource in the console.
      test.use({ allowPageErrors: path === '/no-such-page' });

      for (const colorScheme of ['light', 'dark'] as const) {
        test(`has no violations in ${colorScheme}`, async ({ page }) => {
          await page.emulateMedia({ colorScheme });
          await page.goto(path, { waitUntil: 'networkidle' });
          if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
          else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

          const { violations } = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();

          expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`)).toEqual([]);
        });
      }
    });
  }
});
