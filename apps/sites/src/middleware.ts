import type { MiddlewareHandler } from 'astro';
import { getIsolationScope } from '@sentry/astro';
import type { RegistryConfig } from './sites/registry';
import { registry } from './sites/current';
import { resolveRequest, SITE_COOKIE } from './sites/resolve';
import { robotsTxt } from './seo/robots';
import { legacyFolioPath } from './sites/legacy';
import { sentryTags } from './monitoring';

const EDGE_CACHE = 's-maxage=300, stale-while-revalidate=86400';
const NO_STORE = 'private, no-store';
/** The response header Vercel's CDN reads cache tags from, comma-separated; invalidateByTag purges by them. */
export const CACHE_TAG_HEADER = 'Vercel-Cache-Tag';

/** A copy of the response with extra headers: a rewritten page's headers may be immutable. */
function withHeaders(response: Response, headers: Record<string, string>, status = response.status): Response {
  const copy = new Response(response.body, { status, statusText: response.statusText, headers: new Headers(response.headers) });
  Object.entries(headers).forEach(([name, value]) => copy.headers.set(name, value));
  return copy;
}

/**
 * Serves each request as the site its host (or, outside production, the ?site= override) names,
 * by rewriting to that site's routes under src/pages/<site>/. Hostname-resolved pages may be cached
 * at the edge in production: the CDN's cache key includes the host. Anything that depends on the
 * override cookie, or on its absence (every page outside production), is never cached, since it
 * would otherwise be served for the wrong site.
 */
export function createSiteMiddleware(registry: RegistryConfig, vercelEnv: () => string | undefined): MiddlewareHandler {
  return async (context, next) => {
    // Astro runs the middleware again for the request it rewrote: that one goes to its page as is.
    if (context.locals.rewritten) return next();
    const rewrite = (path: string) => {
      context.locals.rewritten = true;
      return context.rewrite(path);
    };
    const { request, url } = context;
    const resolution = resolveRequest(
      { host: request.headers.get('host') ?? url.host, url, cookie: request.headers.get('cookie') ?? '', vercelEnv: vercelEnv() },
      registry,
    );
    // Before the switch, so redirects and 404s are tagged too. The scope is this request's own.
    getIsolationScope().setTags(sentryTags(resolution.kind === 'site' ? resolution.site : undefined, vercelEnv()));

    switch (resolution.kind) {
      case 'redirect':
        return new Response(null, { status: resolution.status, headers: { Location: resolution.location } });
      case 'not-found':
        return withHeaders(await rewrite('/404'), { 'Cache-Control': NO_STORE }, 404);
      case 'landing':
        // Crawlers send no cookie, so a preview's robots.txt is answered here, closed.
        if (url.pathname === '/robots.txt') {
          return new Response(robotsTxt('home', false, registry), {
            headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': NO_STORE, 'X-Robots-Tag': 'noindex' },
          });
        }
        return withHeaders(await rewrite('/'), { 'Cache-Control': NO_STORE, Vary: 'Cookie', 'X-Robots-Tag': 'noindex' });
      case 'site': {
        const { site, env, via, setCookie } = resolution;
        context.locals.site = { id: site, env, via };
        if (setCookie) context.cookies.set(SITE_COOKIE, setCookie, { path: '/', httpOnly: true, sameSite: 'lax', secure: true });
        // Outside production the cookie can change any page, so only production pages are cached.
        const cookieDependent = via === 'override' || env !== 'production';
        const legacy = site === 'folio' ? legacyFolioPath(url.pathname) : null;
        if (legacy) {
          // The Location is relative, so a preview stays on its own host.
          return new Response(null, {
            status: 301,
            headers: { Location: legacy, 'Cache-Control': cookieDependent ? NO_STORE : EDGE_CACHE, ...(cookieDependent ? { Vary: 'Cookie' } : {}) },
          });
        }
        const response = await rewrite(`/${site}${url.pathname}${url.search}`);
        // Site.astro sets flagsDegraded in its frontmatter, which has run by the time the rewritten
        // response comes back. A page built with fallback flags, or missing content a source failed to
        // give, isn't cached.
        // An answer to a form (a POST) is the reader's own, and is never cached.
        const readOnly = request.method === 'GET' || request.method === 'HEAD';
        const cacheable = readOnly && !cookieDependent && !context.locals.flagsDegraded && !context.locals.contentDegraded;
        // Pages name the content they show in locals.cacheTags; only a cached copy needs them.
        const tags = cacheable ? (context.locals.cacheTags ?? []) : [];
        return withHeaders(response, {
          'Cache-Control': cacheable ? EDGE_CACHE : NO_STORE,
          ...(tags.length ? { [CACHE_TAG_HEADER]: tags.join(',') } : {}),
          ...(cookieDependent ? { Vary: 'Cookie' } : {}),
          ...(env === 'production' ? {} : { 'X-Robots-Tag': 'noindex' }),
        });
      }
    }
  };
}

export const onRequest = createSiteMiddleware(registry, () => process.env.VERCEL_ENV);
