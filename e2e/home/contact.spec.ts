import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect } from '../sites/fixtures';

test.use({ site: 'home' });

/**
 * Answers Cloudflare's script with a stub whose widget passes at once, so the form never waits on a
 * real challenge, and the form's endpoint with `status` and `body`, so nothing is ever sent.
 */
async function stubbed(page: Page, status = 200, body: object = { ok: true }) {
  await page.route('https://challenges.cloudflare.com/**', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile = {
        render: function (el, options) { setTimeout(function () { options.callback('e2e-token'); }); return 'w'; },
        remove: function () {},
      };`,
    }),
  );
  const posts: unknown[] = [];
  await page.route('**/api/contact', route => {
    posts.push(route.request().postDataJSON());
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  });
  return posts;
}

async function fill(page: Page) {
  // Before the island hydrates, a click would submit the form natively.
  await expect(page.locator('astro-island[component-export="Contact"]:not([ssr])')).toHaveCount(1);
  await page.getByLabel('Name').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByLabel('Message').fill('Hello from the E2E run.');
}

test.describe('@smoke contact', () => {
  test('sends a message and confirms it', async ({ page }) => {
    const posts = await stubbed(page);
    await page.goto('/contact');
    await fill(page);

    await page.getByRole('button', { name: 'Send message' }).click();

    await expect(page.getByRole('status')).toHaveText('Thanks, your message is on its way.');
    await expect(page.getByLabel('Name')).toHaveValue('');
    expect(posts).toHaveLength(1);
    // The token shows the page rendered the widget, which needs PUBLIC_TURNSTILE_SITE_KEY at build time.
    expect(posts[0]).toMatchObject({ name: 'Ada', email: 'ada@example.com', website: '', turnstileToken: 'e2e-token' });
  });

  test.describe('a 400', () => {
    // The browser logs the 400 answer as a failed resource.
    test.use({ allowPageErrors: true });

    test("shows the server's field errors", async ({ page }) => {
      await stubbed(page, 400, { error: 'Invalid request', fieldErrors: { email: ['Please enter a valid email address.'] } });
      await page.goto('/contact');
      await fill(page);

      await page.getByRole('button', { name: 'Send message' }).click();

      await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Please enter a valid email address.');
    });
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no axe violations in ${colorScheme}`, async ({ page }) => {
      await stubbed(page);
      await page.emulateMedia({ colorScheme });
      await page.goto('/contact', { waitUntil: 'networkidle' });

      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();

      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(', ')}`)).toEqual([]);
    });
  }
});
