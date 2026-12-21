import { cachedProjectSource } from './cache';
import type { ProjectAdapter, UnifiedProject } from './types';

const result = (title: string) => ({ items: [{ title } as UnifiedProject], errors: [] });

function source(load: () => Promise<ReturnType<typeof result>>): ProjectAdapter & { getProjects: ReturnType<typeof vi.fn> } {
  return { source: 'github', getProjects: vi.fn(load) };
}

describe('cachedProjectSource', () => {
  let clock = 0;
  const now = () => clock;
  beforeEach(() => {
    clock = 0;
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('keeps the source name', () => {
    expect(cachedProjectSource(source(async () => result('A')), { ttlMs: 60_000, now }).source).toBe('github');
  });

  it('serves a result from memory until ttlMs has passed, then loads again', async () => {
    const inner = source(async () => result('A'));
    const cached = cachedProjectSource(inner, { ttlMs: 60_000, now });
    await cached.getProjects();
    clock = 59_999;
    await expect(cached.getProjects()).resolves.toEqual(result('A'));
    expect(inner.getProjects).toHaveBeenCalledTimes(1);
    clock = 60_000;
    await cached.getProjects();
    expect(inner.getProjects).toHaveBeenCalledTimes(2);
  });

  it('shares one load between callers while it is in flight', async () => {
    let finish!: (value: ReturnType<typeof result>) => void;
    const inner = source(() => new Promise(resolve => (finish = resolve)));
    const cached = cachedProjectSource(inner, { ttlMs: 60_000, now });
    const first = cached.getProjects();
    const second = cached.getProjects();
    finish(result('A'));
    await expect(Promise.all([first, second])).resolves.toEqual([result('A'), result('A')]);
    expect(inner.getProjects).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failure: the next call loads again', async () => {
    const inner = source(async () => result('A'));
    inner.getProjects.mockRejectedValueOnce(new Error('GitHub down'));
    const cached = cachedProjectSource(inner, { ttlMs: 60_000, now });
    await expect(cached.getProjects()).rejects.toThrow('GitHub down');
    await expect(cached.getProjects()).resolves.toEqual(result('A'));
    expect(inner.getProjects).toHaveBeenCalledTimes(2);
  });

  it('hands each load to keepAlive, so it can finish after the caller stops waiting', async () => {
    const keepAlive = vi.fn();
    const cached = cachedProjectSource(source(async () => result('A')), { ttlMs: 60_000, now, keepAlive });
    await cached.getProjects();
    expect(keepAlive).toHaveBeenCalledTimes(1);
    await expect(keepAlive.mock.calls[0][0]).resolves.toBeUndefined();
  });

  it('gives keepAlive a promise that never rejects, even when the load does', async () => {
    const keepAlive = vi.fn();
    const inner = source(async () => Promise.reject(new Error('GitHub down')));
    const cached = cachedProjectSource(inner, { ttlMs: 60_000, now, keepAlive });
    await expect(cached.getProjects()).rejects.toThrow('GitHub down');
    await expect(keepAlive.mock.calls[0][0]).resolves.toBeUndefined();
  });

  it('logs how long a load took', async () => {
    const inner = source(async () => {
      clock = 2300;
      return result('A');
    });
    await cachedProjectSource(inner, { ttlMs: 60_000, now }).getProjects();
    expect(console.info).toHaveBeenCalledWith('github projects loaded in 2300 ms');
  });

  it('never caches preview: drafts show on the next request', async () => {
    const inner = source(async () => result('A'));
    const cached = cachedProjectSource(inner, { ttlMs: 60_000, now });
    await cached.getProjects({ preview: true });
    await cached.getProjects({ preview: true });
    expect(inner.getProjects).toHaveBeenCalledTimes(2);
    expect(inner.getProjects).toHaveBeenCalledWith({ preview: true });
  });
});
