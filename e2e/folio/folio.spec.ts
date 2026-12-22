import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from '../sites/fixtures';

test.use({ site: 'folio' });

// Without CMS env (Sanity, GitHub portfolio) the project list is empty, so `lists projects`,
// `filters by the URL and links each filter` and `opens a project page` fail, and the project-page
// accessibility tests skip. The list and 404 tests pass either way.
test.describe('folio', () => {
  // Direct children only: each card also holds a list of stack chips.
  const cards = (page: Page) => page.getByRole('list', { name: 'Projects' }).locator(':scope > li');

  test('lists projects', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Folio' })).toBeVisible();
    await expect(cards(page).first().getByRole('heading', { level: 2 }).getByRole('link')).toBeVisible();
  });

  // A card shows status and year but not its kind, so the kind is checked through the URL, the
  // selected link and the count, which must equal the cards shown.
  test('filters by the URL and links each filter', async ({ page }) => {
    await page.goto('/');
    const kinds = page.getByRole('navigation', { name: 'Filter projects' }).getByRole('group', { name: 'Kind' });
    const option = kinds.getByRole('link').filter({ hasNotText: /^All$/ }).first();
    const label = (await option.textContent())!;

    await option.click();

    await expect(page).toHaveURL(/[?&]kind=[a-z]+(&|$)/);
    await expect(kinds.getByRole('link', { name: label, exact: true })).toHaveAttribute('aria-current', 'true');
    const summary = page.getByText(/^\d+ projects?$/);
    const count = Number.parseInt((await summary.textContent())!, 10);
    await expect(cards(page)).toHaveCount(count);
  });

  test('opens a project page', async ({ page }) => {
    await page.goto('/');
    const link = cards(page).first().getByRole('heading', { level: 2 }).getByRole('link');
    const title = (await link.textContent())!.trim();
    const href = (await link.getAttribute('href'))!;

    await link.click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://folio.brianlusina.com${href}`);
  });

  const violationsOf = async (page: Page) =>
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations.map(
      ({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`,
    );

  for (const colorScheme of ['light', 'dark'] as const) {
    const useScheme = async (page: Page) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/', { waitUntil: 'networkidle' });
      if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);
    };

    test(`has no accessibility violations on the list in ${colorScheme}`, async ({ page }) => {
      await useScheme(page);

      expect(await violationsOf(page)).toEqual([]);
    });

    test(`has no accessibility violations on a project page in ${colorScheme}`, async ({ page }) => {
      await useScheme(page);
      test.skip((await cards(page).count()) === 0, 'no published project on this deployment');

      await cards(page).first().getByRole('heading', { level: 2 }).getByRole('link').click();
      await page.waitForLoadState('networkidle');

      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await violationsOf(page)).toEqual([]);
    });
  }

  test.describe('404', () => {
    // The 404 document's status shows up as a failed resource in the console.
    test.use({ allowPageErrors: true });

    test('answers 404 for an unknown project', async ({ page }) => {
      const response = await page.goto('/projects/no-such-project-e2e');

      expect(response?.status()).toBe(404);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
    });

    test('has no accessibility violations', async ({ page }) => {
      await page.goto('/projects/no-such-project-e2e', { waitUntil: 'networkidle' });

      expect(await violationsOf(page)).toEqual([]);
    });
  });
});
