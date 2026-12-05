import type { Mock } from 'vitest';
import { createRateLimiter, memoryStore, rateLimitStoreFromEnv, upstashStore, type RateLimitStore } from './rateLimit';

const WINDOW = 600_000;

describe('memoryStore', () => {
  it('counts hits per key and resets after the window', async () => {
    let now = 1_000;
    const store = memoryStore(() => now);

    expect(await store.hit('a', WINDOW)).toBe(1);
    expect(await store.hit('a', WINDOW)).toBe(2);
    expect(await store.hit('a', WINDOW)).toBe(3);
    expect(await store.hit('b', WINDOW)).toBe(1);

    now += WINDOW;
    expect(await store.hit('a', WINDOW)).toBe(1);
  });

  it('forgets expired keys once a window has passed', async () => {
    let now = 0;
    const store = memoryStore(() => now);
    await store.hit('old', WINDOW);
    now += WINDOW + 1;
    // The sweep runs on this hit and drops `old`, which then starts again at 1.
    await store.hit('new', WINDOW);
    expect(await store.hit('old', WINDOW)).toBe(1);
  });
});

describe('upstashStore', () => {
  const answer = (status: number, body: unknown) =>
    Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response);

  it('increments and sets the expiry in one pipeline call', async () => {
    const fetch = vi.fn(() => answer(200, [{ result: 3 }, { result: 0 }]));
    const store = upstashStore({ url: 'https://redis.example.com', token: 'tok', fetch });

    expect(await store.hit('k', WINDOW)).toBe(3);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = (fetch as Mock).mock.calls[0];
    expect(url).toBe('https://redis.example.com/pipeline');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ Authorization: 'Bearer tok', 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual([
      ['INCR', 'k'],
      ['PEXPIRE', 'k', '600000', 'NX'],
    ]);
  });

  it('drops trailing slashes from the URL', async () => {
    const fetch = vi.fn(() => answer(200, [{ result: 1 }, { result: 1 }]));
    await upstashStore({ url: 'https://redis.example.com///', token: 't', fetch }).hit('k', WINDOW);
    expect((fetch as Mock).mock.calls[0][0]).toBe('https://redis.example.com/pipeline');
  });

  it('rejects on a non-2xx answer', async () => {
    const store = upstashStore({ url: 'https://r', token: 't', fetch: () => answer(500, { error: 'down' }) });
    await expect(store.hit('k', WINDOW)).rejects.toThrow(/500/);
  });

  it('rejects on a malformed body', async () => {
    const store = upstashStore({ url: 'https://r', token: 't', fetch: () => answer(200, [{ error: 'WRONGTYPE' }]) });
    await expect(store.hit('k', WINDOW)).rejects.toThrow(/Upstash/);
  });

  it('rejects when the expiry was not set, so a count never outlives its window', async () => {
    const store = upstashStore({
      url: 'https://r',
      token: 't',
      fetch: () => answer(200, [{ result: 1 }, { error: 'ERR syntax error' }]),
    });
    await expect(store.hit('k', WINDOW)).rejects.toThrow(/expiry/);
  });

  it('rejects a request slower than its timeout', async () => {
    // AbortSignal.timeout runs on the real clock, so this uses a short real timeout.
    const fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const store = upstashStore({ url: 'https://r', token: 't', fetch: fetch as typeof globalThis.fetch, timeoutMs: 20 });
    await expect(store.hit('k', WINDOW)).rejects.toThrow('aborted');
  });
});

describe('createRateLimiter', () => {
  it('allows 5 hits in the window and limits the 6th', async () => {
    const isLimited = createRateLimiter({ store: memoryStore() });
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await isLimited('rl:contact:1'));
    expect(results).toEqual([false, false, false, false, false, true]);
  });

  it('falls back to the in-memory count when the store rejects', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failing: RateLimitStore = { hit: () => Promise.reject(new Error('down')) };
    const isLimited = createRateLimiter({ store: failing, fallback: memoryStore() });
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await isLimited('rl:contact:1'));
    expect(results).toEqual([false, false, false, false, false, true]);
    expect(warn).toHaveBeenCalled();
  });

  it('uses the in-memory count when no store is configured', async () => {
    const isLimited = createRateLimiter({ fallback: memoryStore(), max: 1 });
    expect(await isLimited('k')).toBe(false);
    expect(await isLimited('k')).toBe(true);
  });

  it('enforces one limit across two limiters sharing a store', async () => {
    const store = memoryStore();
    const first = createRateLimiter({ store });
    const second = createRateLimiter({ store });
    for (let i = 0; i < 5; i++) expect(await (i % 2 ? first : second)('k')).toBe(false);
    expect(await first('k')).toBe(true);
    expect(await second('k')).toBe(true);
  });
});

describe('rateLimitStoreFromEnv', () => {
  it('gives undefined unless both Upstash variables are set', () => {
    expect(rateLimitStoreFromEnv({})).toBeUndefined();
    expect(rateLimitStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://r' })).toBeUndefined();
    expect(rateLimitStoreFromEnv({ UPSTASH_REDIS_REST_TOKEN: 't' })).toBeUndefined();
    expect(rateLimitStoreFromEnv({ UPSTASH_REDIS_REST_URL: 'https://r', UPSTASH_REDIS_REST_TOKEN: 't' })).toBeDefined();
  });
});
