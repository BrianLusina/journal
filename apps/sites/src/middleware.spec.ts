import { loadRegistry } from './sites/registry';
import { CACHE_TAG_HEADER, createSiteMiddleware } from './middleware';

const { setTags } = vi.hoisted(() => ({ setTags: vi.fn() }));
vi.mock('@sentry/astro', () => ({ getIsolationScope: () => ({ setTags }) }));

const registry = loadRegistry({});

const call = async (
  url: string,
  {
    cookie = '',
    vercelEnv = 'production',
    degraded = false,
    contentDegraded = false,
    method = 'GET',
    cacheTags,
  }: { cookie?: string; vercelEnv?: string; degraded?: boolean; contentDegraded?: boolean; method?: string; cacheTags?: string[] } = {},
) => {
  const request = new Request(url, { method, headers: cookie ? { cookie } : {} });
  const rewrites: string[] = [];
  const cookiesSet: [string, string, Record<string, unknown>][] = [];
  const context = {
    request,
    url: new URL(url),
    locals: {} as Record<string, unknown>,
    cookies: { set: (name: string, value: string, options: Record<string, unknown>) => cookiesSet.push([name, value, options]) },
    rewrite: async (path: string) => {
      rewrites.push(path);
      // Site.astro marks the page while it renders, before the response comes back.
      if (degraded) context.locals.flagsDegraded = true;
      if (contentDegraded) context.locals.contentDegraded = true;
      if (cacheTags) context.locals.cacheTags = cacheTags;
      return new Response(`page ${path}`, { status: 200, headers: { 'Content-Type': 'text/html' } });
    },
  };
  const response = await createSiteMiddleware(registry, () => vercelEnv)(context as never, async () => new Response('next'));
  return { response: response as Response, rewrites, cookiesSet, locals: context.locals };
};

// Astro runs the middleware again for a rewritten request, with the same locals.
const callLikeAstro = async (url: string, vercelEnv = 'production') => {
  const middleware = createSiteMiddleware(registry, () => vercelEnv);
  const locals: Record<string, unknown> = {};
  const served: string[] = [];
  const contextFor = (target: string): unknown => ({
    request: new Request(target),
    url: new URL(target),
    locals,
    cookies: { set: () => undefined },
    rewrite: async (path: string) =>
      middleware(contextFor(new URL(path, target).toString()) as never, async () => {
        served.push(path);
        return new Response(`page ${path}`);
      }) as Promise<Response>,
  });
  const response = (await middleware(contextFor(url) as never, async () => new Response('next'))) as Response;
  return { response, served };
};

describe('the sites middleware', () => {
  it('lets the request it rewrote reach its page, instead of resolving it again', async () => {
    const { response, served } = await callLikeAstro('https://folio.brianlusina.com/');

    expect(served).toEqual(['/folio/']);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('page /folio/');
  });

  it('serves a site by hostname through its route prefix, cached at the edge', async () => {
    const { response, rewrites, locals } = await call('https://folio.brianlusina.com/p?x=1');

    expect(rewrites).toEqual(['/folio/p?x=1']);
    expect(locals.site).toEqual({ id: 'folio', env: 'production', via: 'host' });
    expect(response.headers.get('Cache-Control')).toBe('s-maxage=300, stale-while-revalidate=86400');
    expect(response.headers.get('X-Robots-Tag')).toBeNull();
  });

  it('keeps a production page out of the edge cache when its flags were read without a provider', async () => {
    const { response } = await call('https://brianlusina.com/', { degraded: true });

    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('does not cache a page whose content is degraded', async () => {
    const { response } = await call('https://brianlusina.com/', { contentDegraded: true, cacheTags: ['profile'] });

    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get(CACHE_TAG_HEADER)).toBeNull();
  });

  it.each(['POST', 'PUT', 'DELETE'])('never edge-caches an answer to a %s, even in production', async method => {
    const { response } = await call('https://brianlusina.com/api/contact', { method });

    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it("tags a cacheable page with the page's cache tags", async () => {
    const { response } = await call('https://folio.brianlusina.com/', { cacheTags: ['projects', 'posts'] });

    expect(response.headers.get('Cache-Control')).toBe('s-maxage=300, stale-while-revalidate=86400');
    expect(response.headers.get(CACHE_TAG_HEADER)).toBe('projects,posts');
  });

  it('sends no cache tags on an uncached page', async () => {
    const staging = await call('https://staging.folio.brianlusina.com/', { vercelEnv: 'preview', cacheTags: ['projects'] });
    const degraded = await call('https://folio.brianlusina.com/', { degraded: true, cacheTags: ['projects'] });
    const untagged = await call('https://folio.brianlusina.com/');

    for (const { response } of [staging, degraded, untagged]) expect(response.headers.get(CACHE_TAG_HEADER)).toBeNull();
  });

  it('edge-caches a HEAD like a GET', async () => {
    const { response } = await call('https://brianlusina.com/', { method: 'HEAD' });

    expect(response.headers.get('Cache-Control')).toBe('s-maxage=300, stale-while-revalidate=86400');
  });

  it('serves the override, remembers it in a cookie, and keeps the answer out of every cache', async () => {
    const { response, rewrites, cookiesSet } = await call('https://journal-x.vercel.app/?site=folio', { vercelEnv: 'preview' });

    expect(rewrites).toEqual(['/folio/?site=folio']);
    expect(cookiesSet).toEqual([['site', 'folio', { path: '/', httpOnly: true, sameSite: 'lax', secure: true }]]);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Vary')).toBe('Cookie');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('redirects an old folio URL permanently, dropping its query', async () => {
    const { response, rewrites } = await call('https://folio.brianlusina.com/projects/oss/Journal?owner=BrianLusina');

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/projects/journal');
    expect(response.headers.get('Cache-Control')).toBe('s-maxage=300, stale-while-revalidate=86400');
    expect(response.headers.get('Vary')).toBeNull();
    expect(rewrites).toEqual([]);
  });

  it('keeps an old folio redirect out of every cache when it depends on the cookie, and remembers the override', async () => {
    const { response, cookiesSet } = await call('https://journal-x.vercel.app/projects/work?site=folio', { vercelEnv: 'preview' });

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/?kind=work');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Vary')).toBe('Cookie');
    expect(cookiesSet).toHaveLength(1);
  });

  it('does not redirect old folio paths on home', async () => {
    const { response, rewrites } = await call('https://brianlusina.com/projects/oss/Journal');

    expect(response.status).not.toBe(301);
    expect(rewrites).toEqual(['/home/projects/oss/Journal']);
  });

  it('shows the landing page on a preview without an override, uncached', async () => {
    const { response, rewrites } = await call('https://journal-x.vercel.app/', { vercelEnv: 'preview' });

    expect(rewrites).toEqual(['/']);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Vary')).toBe('Cookie');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('answers an unknown host with the 404 page and a 404 status', async () => {
    const { response, rewrites } = await call('https://evil.example/');

    expect(rewrites).toEqual(['/404']);
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('redirects www to the apex', async () => {
    const { response } = await call('https://www.brianlusina.com/a');

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('https://brianlusina.com/a');
  });

  it('keeps staging out of search engines', async () => {
    const { response } = await call('https://staging.brianlusina.com/', { vercelEnv: 'preview' });

    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('closes a preview to crawlers even without an override cookie', async () => {
    const { response, rewrites } = await call('https://journal-x.vercel.app/robots.txt', { vercelEnv: 'preview' });

    expect(rewrites).toEqual([]);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(await response.text()).toBe('User-agent: *\nDisallow: /\n');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('keeps hostname-resolved staging pages out of the edge cache, since the cookie can change them', async () => {
    const { response, locals } = await call('https://staging.brianlusina.com/', { vercelEnv: 'preview' });

    expect(locals.site).toEqual({ id: 'home', env: 'staging', via: 'host' });
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Vary')).toBe('Cookie');
  });

  describe('tags every request for Sentry', () => {
    beforeEach(() => setTags.mockClear());

    it('with its site and environment', async () => {
      await call('https://brianlusina.com/', { vercelEnv: 'preview' });

      expect(setTags).toHaveBeenCalledWith({ site: 'home', environment: 'preview' });
    });

    it('once, not again for the request it rewrote', async () => {
      await callLikeAstro('https://brianlusina.com/');

      expect(setTags).toHaveBeenCalledTimes(1);
    });

    it('on a redirect within a site', async () => {
      await call('https://folio.brianlusina.com/projects/work');

      expect(setTags).toHaveBeenCalledWith({ site: 'folio', environment: 'production' });
    });

    it("on a redirect host, which resolves no site, as 'none'", async () => {
      await call('https://www.brianlusina.com/a');

      expect(setTags).toHaveBeenCalledWith({ site: 'none', environment: 'production' });
    });

    it("on a not-found request, as 'none'", async () => {
      await call('https://brianlusina.com/home/');

      expect(setTags).toHaveBeenCalledWith({ site: 'none', environment: 'production' });
    });
  });
});
