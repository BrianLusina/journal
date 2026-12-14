import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { FormRequest, FormResponse } from '../forms/handler';
import { toFetchHandler } from './fetch';
import { toVercelHandler } from './vercel';

const answer: FormResponse = { status: 405, body: { error: 'Method not allowed' }, headers: { Allow: 'POST' } };

describe('toVercelHandler', () => {
  const response = () => {
    const res = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);
    return res;
  };

  it('passes method, body and the first forwarded IP, and writes status, headers and JSON', async () => {
    const handler = vi.fn((_: FormRequest) => Promise.resolve(answer));
    const res = response();
    const req = { method: 'GET', body: { a: 1 }, headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1' } };

    await toVercelHandler(handler)(req as unknown as VercelRequest, res as unknown as VercelResponse);

    expect(handler).toHaveBeenCalledWith({ method: 'GET', body: { a: 1 }, ip: '203.0.113.5' });
    expect(res.setHeader).toHaveBeenCalledWith('Allow', 'POST');
    expect(res.status).toHaveBeenCalledWith(405);
    expect(res.json).toHaveBeenCalledWith({ error: 'Method not allowed' });
  });

  it.each([
    ['the socket address', { headers: { 'x-forwarded-for': ['198.51.100.2'] } }, '198.51.100.2'],
    ['the socket address without a header', { headers: {}, socket: { remoteAddress: '192.0.2.1' } }, '192.0.2.1'],
    ['unknown', { headers: {} }, 'unknown'],
  ])('falls back to %s', async (_, req, ip) => {
    const handler = vi.fn((_: FormRequest) => Promise.resolve({ status: 200, body: { ok: true } }));
    await toVercelHandler(handler)({ method: 'POST', ...req } as unknown as VercelRequest, response() as unknown as VercelResponse);
    expect(handler.mock.calls[0][0].ip).toBe(ip);
  });
});

describe('toFetchHandler', () => {
  it('passes method, parsed JSON and the IP, and writes status, headers and JSON', async () => {
    const handler = vi.fn((_: FormRequest) => Promise.resolve(answer));
    const request = new Request('https://brianlusina.com/api/contact', { method: 'POST', body: '{"a":1}' });

    const res = await toFetchHandler(handler)(request, '203.0.113.7');

    expect(handler).toHaveBeenCalledWith({ method: 'POST', body: { a: 1 }, ip: '203.0.113.7' });
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('POST');
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(await res.json()).toEqual({ error: 'Method not allowed' });
  });

  it('hands a body that is not JSON to the handler as undefined', async () => {
    const handler = vi.fn((_: FormRequest) => Promise.resolve({ status: 400, body: { error: 'Invalid request' } }));
    const request = new Request('https://brianlusina.com/api/contact', { method: 'POST', body: 'email=a@b.c' });

    const res = await toFetchHandler(handler)(request, '203.0.113.7');

    expect(handler.mock.calls[0][0].body).toBeUndefined();
    expect(res.status).toBe(400);
  });
});

describe('both adapters', () => {
  it('passes the Authorization header through both adapters', async () => {
    const handler = vi.fn((_: FormRequest) => Promise.resolve({ status: 200, body: {} }));
    const res = { status: vi.fn(), json: vi.fn(), setHeader: vi.fn() };
    res.status.mockReturnValue(res);
    const req = { method: 'POST', body: {}, headers: { authorization: 'Bearer s3cret' } };
    await toVercelHandler(handler)(req as unknown as VercelRequest, res as unknown as VercelResponse);
    await toFetchHandler(handler)(
      new Request('https://brianlusina.com/api/revalidate', { method: 'POST', body: '{}', headers: { Authorization: 'Bearer s3cret' } }),
      '203.0.113.7',
    );

    expect(handler.mock.calls.map(([request]) => request.authorization)).toEqual(['Bearer s3cret', 'Bearer s3cret']);
  });
});
