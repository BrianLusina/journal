/** The deployment under test: `E2E_BASE_URL`, trimmed and without a trailing slash. */
export function resolveBaseURL(env: NodeJS.ProcessEnv): string | undefined {
  const value = env.E2E_BASE_URL?.trim().replace(/\/+$/, '');

  return value || undefined;
}

function originOf(url: string): string | undefined {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** Whether `url` is served by the deployment under test. A URL that doesn't parse is not. */
export function isSameOrigin(url: string, baseURL: string): boolean {
  const origin = originOf(url);

  return origin !== undefined && origin === originOf(baseURL);
}

/**
 * The headers that let a request through Vercel's Deployment Protection. They go only to the
 * deployment under test, so the secret never reaches a third-party host such as a CDN or analytics.
 */
export function bypassHeadersFor(
  requestUrl: string,
  baseURL: string,
  secret: string | undefined,
): Record<string, string> {
  if (!secret || !isSameOrigin(requestUrl, baseURL)) return {};

  // No x-vercel-set-bypass-cookie: it makes Vercel redirect (307) to set a cookie, and every
  // same-origin request carries this header anyway.
  return { 'x-vercel-protection-bypass': secret };
}

/**
 * Whether the deployment under test should show the analytics consent banner: `E2E_EXPECT_ANALYTICS`
 * is `on` or `off`, or unset when it isn't known (the flag can come from Edge Config, which the
 * tests can't read). Any other value throws, so a typo fails the run rather than skipping the check.
 */
export function expectedAnalytics(env: NodeJS.ProcessEnv): boolean | undefined {
  const value = env.E2E_EXPECT_ANALYTICS?.trim().toLowerCase();
  if (!value) return undefined;
  if (value === 'on') return true;
  if (value === 'off') return false;
  throw new Error(`E2E_EXPECT_ANALYTICS must be "on" or "off", not "${env.E2E_EXPECT_ANALYTICS}"`);
}

/** Whether `url` is a Vercel Web Analytics request (its script or a page view), which tests block. */
export function isVercelInsights(url: string): boolean {
  try {
    return new URL(url).pathname.startsWith('/_vercel/insights/');
  } catch {
    return false;
  }
}

/** Whether `url` goes to a Sentry DSN's ingest host (`o<org>.ingest[.<region>].sentry.io`), which tests stub. */
export function isSentryIngest(url: string): boolean {
  try {
    return /\.ingest\.([a-z]+\.)?sentry\.io$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
}
