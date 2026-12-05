import type { APIContext } from 'astro';
import type { Mock } from 'vitest';
import { POST } from './contact';

// The route builds its rate limiter on import, so Upstash variables in the shell would send it to
// real Redis past the fetch mock. vi.hoisted runs before the imports.
const upstash = vi.hoisted(() => {
  const saved = { url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN };
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  return saved;
});

const env = {
  RESEND_API_KEY: 're_test',
  CONTACT_TO_EMAIL: 'owner@example.com',
  CONTACT_FROM_EMAIL: 'Site <forms@example.com>',
  TURNSTILE_SECRET_KEY: 'ts_secret',
};
const message = { name: 'Ada', email: 'ada@example.com', subject: 'Hello', message: 'Lovely site.', website: '' };

const post = (body: string, clientAddress: string) =>
  POST({
    request: new Request('https://brianlusina.com/api/contact', { method: 'POST', body }),
    clientAddress,
  } as APIContext) as Promise<Response>;

const originalEnv = process.env;

beforeEach(() => {
  process.env = { ...originalEnv, ...env };
  global.fetch = vi.fn((url: string) =>
    Promise.resolve(new Response(url.includes('turnstile') ? '{"success":true}' : '{"id":"1"}', { status: 200 })),
  ) as unknown as typeof fetch;
});

afterAll(() => {
  process.env = originalEnv;
  if (upstash.url !== undefined) process.env.UPSTASH_REDIS_REST_URL = upstash.url;
  if (upstash.token !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = upstash.token;
});

describe('POST /api/contact on home', () => {
  it('answers through the shared handler with the client address and site home', async () => {
    const response = await post(JSON.stringify({ ...message, site: 'blog', turnstileToken: 'tok' }), '203.0.113.20');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    const calls = (global.fetch as unknown as Mock).mock.calls;
    const turnstile = calls.find(([url]) => String(url).includes('siteverify'));
    expect(String(turnstile?.[1].body)).toContain('remoteip=203.0.113.20');
    const email = calls.find(([url]) => url === 'https://api.resend.com/emails');
    expect(JSON.parse(email?.[1].body).text).toBe('From: Ada <ada@example.com>\nSite: home\n\nLovely site.');
  });

  it('answers 400 to a body that is not JSON', async () => {
    const response = await post('name=Ada', '203.0.113.21');

    expect(response.status).toBe(400);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
