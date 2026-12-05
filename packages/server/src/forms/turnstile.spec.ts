import type { Mock } from 'vitest';
import { verifyTurnstile } from './turnstile';

const reply = (status: number, body: unknown) =>
  Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response);

const options = (fetch: unknown) => ({ secret: 's', ip: '203.0.113.1', fetch: fetch as typeof globalThis.fetch });

describe('verifyTurnstile', () => {
  it('posts the secret, token and IP form-encoded to siteverify', async () => {
    const fetch = vi.fn(() => reply(200, { success: true }));

    expect(await verifyTurnstile('t', options(fetch))).toBe('passed');
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = (fetch as Mock).mock.calls[0];
    expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/x-www-form-urlencoded' });
    expect(String(init.body)).toBe('secret=s&response=t&remoteip=203.0.113.1');
  });

  it('fails a missing token without calling siteverify', async () => {
    const fetch = vi.fn();
    expect(await verifyTurnstile(undefined, options(fetch))).toBe('failed');
    expect(await verifyTurnstile('', options(fetch))).toBe('failed');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('fails success: false', async () => {
    const fetch = vi.fn(() => reply(200, { success: false, 'error-codes': ['invalid-input-response'] }));
    expect(await verifyTurnstile('t', options(fetch))).toBe('failed');
  });

  it.each([
    ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
    ['a non-2xx answer', () => reply(500, {})],
    ['a timeout', () => Promise.reject(new DOMException('timed out', 'TimeoutError'))],
  ])('reports %s as unavailable', async (_, fetch) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await verifyTurnstile('t', options(vi.fn(fetch)))).toBe('unavailable');
  });

  it('gives siteverify a timeout', async () => {
    const fetch = vi.fn(() => reply(200, { success: true }));
    await verifyTurnstile('t', options(fetch));
    expect((fetch as Mock).mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
