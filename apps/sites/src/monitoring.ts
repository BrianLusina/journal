/** The tags on every Sentry event: the site that served it ('none' when no site resolved) and the Vercel environment. */
export function sentryTags(site: string | undefined, vercelEnv: string | undefined) {
  return { site: site ?? 'none', environment: vercelEnv ?? 'development' };
}

/**
 * Sentry's options, shared by the browser and the server; undefined without a DSN, so Sentry stays
 * off locally, in tests and in CI builds. Sentry 11 has no sendDefaultPii: it collects the reader's
 * IP address, cookies, request headers (which carry the IP again), bodies (the contact form) and
 * URL query strings unless dataCollection turns them off.
 */
export function sentryOptions(dsn: string | undefined) {
  if (!dsn) return undefined;
  return {
    dsn,
    dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
    tracesSampleRate: 0.2,
  };
}
