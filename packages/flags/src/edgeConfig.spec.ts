import { EDGE_CONFIG_TTL_MS, edgeConfigProvider } from './edgeConfig';

// Reads are cached per store for the module's lifetime, so each test uses a store of its own.
let store = 0;
const connection = () => `https://edge-config.vercel.com/ecfg_${++store}?token=tok-1`;
const json = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body }) as Response;

describe('edgeConfigProvider', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));

  it('reads every item of the store named by the connection string', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ analytics: true }));

    await expect(edgeConfigProvider('https://edge-config.vercel.com/ecfg_abc?token=tok-1', { fetch, now: () => 0 }).read()).resolves.toEqual({
      analytics: true,
    });
    expect(fetch).toHaveBeenCalledWith('https://edge-config.vercel.com/ecfg_abc/items?token=tok-1', { signal: expect.any(AbortSignal) });
  });

  it('keeps boolean values only, flag by flag', async () => {
    const fetch = vi.fn().mockResolvedValue(json({ analytics: true, banner: 'yes', limit: 3, search: false }));

    await expect(edgeConfigProvider(connection(), { fetch, now: () => 0 }).read()).resolves.toEqual({ analytics: true, search: false });
  });

  it('reuses a read until the TTL passes, then reads again', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({ analytics: true })).mockResolvedValueOnce(json({ analytics: false }));
    let clock = 1_000;
    const store = edgeConfigProvider('https://edge-config.vercel.com/ecfg_ttl?token=t', { fetch, now: () => clock });

    await store.read();
    clock += EDGE_CONFIG_TTL_MS - 1;
    await expect(store.read()).resolves.toEqual({ analytics: true });
    expect(fetch).toHaveBeenCalledTimes(1);

    clock += 1;
    await expect(store.read()).resolves.toEqual({ analytics: false });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('shares one read between renders that miss the cache together', async () => {
    const pending: ((response: Response) => void)[] = [];
    const fetch = vi.fn(() => new Promise<Response>(resolve => pending.push(resolve)));
    const url = connection();
    const first = edgeConfigProvider(url, { fetch, now: () => 0 }).read();
    const second = edgeConfigProvider(url, { fetch, now: () => 0 }).read();

    for (const answer of pending) answer(json({ analytics: true }));

    await expect(Promise.all([first, second])).resolves.toEqual([{ analytics: true }, { analytics: true }]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('gives up on a read that never answers, so the next render reads again', async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockReturnValueOnce(new Promise<Response>(() => undefined))
      .mockResolvedValueOnce(json({ analytics: true }));
    const store = edgeConfigProvider(connection(), { fetch, now: () => 0, timeoutMs: 300 });

    const hung = expect(store.read()).rejects.toThrow('longer than 300 ms');
    await vi.advanceTimersByTimeAsync(300);
    await hung;

    await expect(store.read()).resolves.toEqual({ analytics: true });
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('reads again after a shared read fails, rather than caching the failure', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json({ analytics: true }));
    const store = edgeConfigProvider(connection(), { fetch, now: () => 0 });

    await expect(store.read()).rejects.toThrow('500');
    await expect(store.read()).resolves.toEqual({ analytics: true });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['no connection string', () => undefined],
    ['a connection string without a token', () => 'https://edge-config.vercel.com/ecfg_notoken'],
  ])('reads nothing, and fetches nothing, with %s: the store is not configured', async (_, store) => {
    const fetch = vi.fn();

    await expect(edgeConfigProvider(store(), { fetch, now: () => 0 }).read()).resolves.toEqual({});
    expect(fetch).not.toHaveBeenCalled();
  });

  // A failure rejects, so resolveFlags skips the provider and can report the read as degraded.
  it.each([
    ['a 401', connection, () => json({ error: 'unauthorized' }, 401)],
    ['a body that is not JSON', connection, () => ({ ok: true, status: 200, json: async () => Promise.reject(new SyntaxError('bad')) }) as unknown as Response],
    ['a body that is not an object', connection, () => json(['analytics'])],
    ['a network error', connection, () => Promise.reject(new TypeError('fetch failed'))],
  ])('fails the read with %s', async (_, store, answer) => {
    const fetch = vi.fn().mockImplementation(answer);

    await expect(edgeConfigProvider(store(), { fetch, now: () => 0 }).read()).rejects.toThrow();
  });
});
