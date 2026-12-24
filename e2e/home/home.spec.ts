import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { test, expect, isPreview } from '../sites/fixtures';
import registry from '../../apps/sites/sites.config.json';

test.use({ site: 'home' });

// Without CMS env (Sanity, Notion, Contentful, GitHub) the section and link tests fail: a section
// with no content renders nothing. The accessibility test passes either way.
test.describe('home', () => {
  const section = (page: Page, name: string) =>
    page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name }) });

  test('shows every section', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Brian Lusina' })).toBeVisible();
    for (const name of ['Experience', 'Featured projects', 'Featured posts', 'Get in touch']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }
    for (const name of ['Experience', 'Featured projects', 'Featured posts']) {
      await expect(section(page, name).getByRole('heading', { level: 3 }).first()).toBeVisible();
    }
  });

  test('links projects to folio and posts to the blog, in this environment', async ({ page, baseURL }) => {
    await page.goto('/');

    const hrefOf = async (link: Locator) => new URL((await link.getAttribute('href'))!, baseURL);
    const projectHref = await hrefOf(section(page, 'Featured projects').getByRole('heading', { level: 3 }).first().getByRole('link'));
    const posts = section(page, 'Featured posts');
    const postHref = await hrefOf(posts.getByRole('link').filter({ has: page.getByRole('heading', { level: 3 }) }).first());
    const allPostsHref = await hrefOf(posts.getByRole('link', { name: 'View all articles' }));

    if (isPreview(baseURL!)) {
      expect(projectHref.origin).toBe(new URL(baseURL!).origin);
      expect(projectHref.searchParams.get('site')).toBe('folio');
      for (const href of [postHref, allPostsHref]) expect(href.host).toBe(registry.environments.staging.blog);
    } else {
      // The header's links come from the same registry lookup; reading them avoids a host list.
      const nav = page.getByRole('navigation', { name: 'Sites' });
      const folio = await hrefOf(nav.getByRole('link', { name: 'Folio' }));
      const blog = await hrefOf(nav.getByRole('link', { name: 'Blog' }));
      expect(projectHref.origin).toBe(folio.origin);
      for (const href of [postHref, allPostsHref]) expect(href.origin).toBe(blog.origin);
    }
    expect(projectHref.pathname).toMatch(/^\/projects\/[^/]+$/);
    expect(postHref.pathname).toMatch(/^\/article\/[^/]+\/[^/]+$/);
    expect(allPostsHref.pathname).toBe('/articles');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no accessibility violations in ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.goto('/', { waitUntil: 'networkidle' });
      if (colorScheme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/);
      else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/);

      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`)).toEqual([]);
    });
  }
});
