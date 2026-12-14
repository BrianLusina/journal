import type { VercelRequest, VercelResponse } from '@vercel/node';
import { invalidateByTag } from '@vercel/functions';
import revalidateHandler from '../revalidate';

vi.mock('@vercel/functions', () => ({ invalidateByTag: vi.fn(async () => undefined) }));

const send = async (authorization?: string) => {
  const res = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockReturnValue(res);
  const req = {
    method: 'POST',
    body: { source: 'sanity', type: 'blogPost' },
    headers: { 'x-forwarded-for': '203.0.113.1', ...(authorization ? { authorization } : {}) },
  };
  await revalidateHandler(req as unknown as VercelRequest, res as unknown as VercelResponse);
  return res;
};

beforeEach(() => {
  vi.stubEnv('REVALIDATE_SECRET', 's');
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/revalidate', () => {
  it('invalidates with the right secret', async () => {
    const res = await send('Bearer s');
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ revalidated: ['posts'] });
    expect(invalidateByTag).toHaveBeenCalledWith(['posts']);
  });

  it('rejects without it', async () => {
    const res = await send();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, no-store');
  });
});
