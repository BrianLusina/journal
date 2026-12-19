import AxeBuilder from '@axe-core/playwright';
import { test, expect, isPreview } from '../sites/fixtures';
import registry from '../../apps/sites/sites.config.json';

test.use({ site: 'home' });

// The sections come from the CMS sources, so these tests need them configured (Sanity, Notion,
// Contentful, GitHub): a section with no content renders nothing.
test.describe('home', () => {
  test('shows every section', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Brian Lusina' })).toBeVisible();
    for (const name of ['Experience', 'Featured projects', 'Featured posts', 'Get in touch']) {
      await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
    }

    const section = (name: string) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name }) });
    for (const name of ['Experience', 'Featured projects', 'Featured posts']) {
      await expect(section(name).getByRole('heading', { level: 3 }).first()).toBeVisible();
    }
  });

  test('links projects to folio and posts to the blog, in this environment', async ({ page, baseURL }) => {
    await page.goto('/');

    const projects = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Featured projects' }) });
    const posts = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Featured posts' }) });
    const projectLink = projects.getByRole('heading', { level: 3 }).first().getByRole('link');
    const postLink = posts.getByRole('link', { name: 'View all articles' });
    const projectHref = new URL((await projectLink.getAttribute('href'))!, baseURL);
    const postsHref = new URL((await postLink.getAttribute('href'))!, baseURL);

    if (isPreview(baseURL!)) {
      expect(projectHref.origin).toBe(new URL(baseURL!).origin);
      expect(projectHref.searchParams.get('site')).toBe('folio');
      expect(postsHref.host).toBe(registry.environments.staging.blog);
    } else {
      // The header's links come from the same registry lookup; reading them avoids a host list.
      const nav = page.getByRole('navigation', { name: 'Sites' });
      const folio = new URL((await nav.getByRole('link', { name: 'Folio' }).getAttribute('href'))!, baseURL);
      const blog = new URL((await nav.getByRole('link', { name: 'Blog' }).getAttribute('href'))!, baseURL);
      expect(projectHref.host).toBe(folio.host);
      expect(postsHref.host).toBe(blog.host);
    }
    expect(projectHref.pathname).toMatch(/^\/projects\/[^/]+$/);
    expect(postsHref.pathname).toBe('/articles');
  });

  test('has no accessibility violations', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`)).toEqual([]);
  });
});
