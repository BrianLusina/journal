import type { ProjectAdapter } from './types';

type Result = Awaited<ReturnType<ProjectAdapter['getProjects']>>;

/**
 * `adapter` with its published projects kept in memory for `ttlMs`. Callers share one load while it
 * is in flight. A failure isn't kept, and preview always loads afresh. Each load goes to `keepAlive`
 * (e.g. Vercel's `waitUntil`), so a load a page stopped waiting for can finish and fill the cache.
 */
export function cachedProjectSource(
  adapter: ProjectAdapter,
  { ttlMs, keepAlive, now = Date.now }: { ttlMs: number; keepAlive?: (load: Promise<unknown>) => void; now?: () => number },
): ProjectAdapter {
  let kept: { value: Result; at: number } | undefined;
  let pending: Promise<Result> | undefined;
  return {
    source: adapter.source,
    getProjects(options = {}) {
      if (options.preview) return adapter.getProjects(options);
      if (kept && now() - kept.at < ttlMs) return Promise.resolve(kept.value);
      if (pending) return pending;
      const started = now();
      const load = adapter.getProjects(options).then(value => {
        kept = { value, at: now() };
        console.info(`${adapter.source} projects loaded in ${kept.at - started} ms`);
        return value;
      });
      pending = load.finally(() => (pending = undefined));
      keepAlive?.(pending.then(
        () => undefined,
        () => undefined,
      ));
      return pending;
    },
  };
}
