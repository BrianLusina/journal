export const RATE_LIMIT_MAX_REQUESTS = 5;
export const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
/** How long a form waits on Upstash before it counts in memory instead. */
export const UPSTASH_TIMEOUT_MS = 1_000;

/** Somewhere to count requests. `hit` records one and resolves to the count in the current window. */
export type RateLimitStore = { hit(key: string, windowMs: number): Promise<number> };

/**
 * Counts in this instance's memory. That is best-effort: Vercel runs several instances and recycles
 * them, each with its own count. It is the fallback for when Upstash isn't configured or doesn't answer.
 */
export function memoryStore(now: () => number = Date.now): RateLimitStore {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = now();

  return {
    async hit(key, windowMs) {
      const time = now();
      // Forget expired keys once per window, so a long-lived instance only keeps recent ones.
      if (time - lastSweep > windowMs) {
        lastSweep = time;
        hits.forEach((hit, k) => hit.resetAt <= time && hits.delete(k));
      }
      const hit = hits.get(key);
      if (!hit || hit.resetAt <= time) {
        hits.set(key, { count: 1, resetAt: time + windowMs });
        return 1;
      }
      hit.count += 1;
      return hit.count;
    },
  };
}

/** `url` without trailing slashes, in linear time (a `/\/+$/` regex is quadratic on many slashes). */
function withoutTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
}

/**
 * Counts in Upstash Redis over its REST API, so every instance shares one count. INCR and PEXPIRE NX
 * go in one pipeline call: the window starts at the first hit and isn't extended by later ones.
 */
export function upstashStore({
  url,
  token,
  fetch = globalThis.fetch,
  timeoutMs = UPSTASH_TIMEOUT_MS,
}: {
  url: string;
  token: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}): RateLimitStore {
  return {
    async hit(key, windowMs) {
      const answer = await fetch(`${withoutTrailingSlashes(url)}/pipeline`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify([
          ['INCR', key],
          ['PEXPIRE', key, String(windowMs), 'NX'],
        ]),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!answer.ok) throw new Error(`Upstash answered ${answer.status}`);
      const body = (await answer.json()) as Array<{ result?: unknown }>;
      const count = Array.isArray(body) ? body[0]?.result : undefined;
      if (typeof count !== 'number') throw new Error('Upstash answered without a count');
      // A count without its expiry would never reset, so the memory count stands in for it instead.
      if (typeof body[1]?.result !== 'number') throw new Error('Upstash did not set the expiry');
      return count;
    },
  };
}

/** The Upstash store when both its variables are set, else undefined. */
export function rateLimitStoreFromEnv(env: Record<string, string | undefined>): RateLimitStore | undefined {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? upstashStore({ url, token }) : undefined;
}

const sharedFallback = memoryStore();

/**
 * Resolves to true when `key` has gone over `max` hits in `windowMs`. It uses `store`, and the
 * in-memory `fallback` when there is no store or the store fails, so a form never fails or waits
 * because of its rate limit.
 */
export function createRateLimiter({
  store,
  fallback = sharedFallback,
  max = RATE_LIMIT_MAX_REQUESTS,
  windowMs = RATE_LIMIT_WINDOW_MS,
}: {
  store?: RateLimitStore;
  fallback?: RateLimitStore;
  max?: number;
  windowMs?: number;
}): (key: string) => Promise<boolean> {
  return async key => {
    let count: number;
    try {
      count = store ? await store.hit(key, windowMs) : await fallback.hit(key, windowMs);
    } catch (error) {
      console.warn('Rate limit store failed, counting in memory', error);
      count = await fallback.hit(key, windowMs);
    }
    return count > max;
  };
}
