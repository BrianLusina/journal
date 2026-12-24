import type { APIContext } from 'astro';
import { invalidateByTag } from '@vercel/functions';
import { ALL, POST } from './revalidate';

vi.mock('@vercel/functions', () => ({ invalidateByTag: vi.fn(async () => undefined) }));

const post = (authorization?: string, payload: object = { source: 'sanity', type: 'blogPost' }) =>
  POST({
    request: new Request('https://brianlusina.com/api/revalidate', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: authorization ? { Authorization: authorization } : {},
    }),
    clientAddress: '203.0.113.1',
  } as APIContext) as Promise<Response>;

beforeEach(() => {
  vi.stubEnv('REVALIDATE_SECRET', 's');
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/revalidate', () => {
  it('invalidates with the right secret', async () => {
    const response = await post('Bearer s');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ revalidated: ['posts'] });
    expect(invalidateByTag).toHaveBeenCalledWith(['posts']);
  });

  it('calls the deploy hook for a GitHub push', async () => {
    const hook = vi.fn<typeof fetch>(async () => new Response(null, { status: 201 }));
    vi.stubGlobal('fetch', hook);
    vi.stubEnv('SITES_DEPLOY_HOOK_URL', 'https://api.vercel.com/v1/integrations/deploy/prj_x/y');
    try {
      const response = await post('Bearer s', { source: 'github', repo: 'koin' });
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ revalidated: [], redeployed: true });
      expect(hook).toHaveBeenCalledWith('https://api.vercel.com/v1/integrations/deploy/prj_x/y', expect.objectContaining({ method: 'POST' }));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('answers a GitHub push with 503 until SITES_DEPLOY_HOOK_URL is set', async () => {
    vi.stubEnv('SITES_DEPLOY_HOOK_URL', '');
    const response = await post('Bearer s', { source: 'github', repo: 'koin' });
    expect(response.status).toBe(503);
  });

  it('rejects without it', async () => {
    const response = await post();
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('answers other methods with 405, not a 404', async () => {
    const response = (await ALL({
      request: new Request('https://brianlusina.com/api/revalidate'),
      clientAddress: '203.0.113.1',
    } as APIContext)) as Response;
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST');
  });
});
