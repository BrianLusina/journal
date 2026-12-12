import type { APIContext } from 'astro';
import { invalidateByTag } from '@vercel/functions';
import { POST } from './revalidate';

vi.mock('@vercel/functions', () => ({ invalidateByTag: vi.fn(async () => undefined) }));

const post = (authorization?: string) =>
  POST({
    request: new Request('https://brianlusina.com/api/revalidate', {
      method: 'POST',
      body: JSON.stringify({ source: 'sanity', type: 'blogPost' }),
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

  it('rejects without it', async () => {
    const response = await post();
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
  });
});
