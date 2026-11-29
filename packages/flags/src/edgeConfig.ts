import { FLAG_PROVIDER_TIMEOUT_MS, type FlagProvider } from './resolve';

/**
 * How long a read is reused, per server instance. Hobby allows 100,000 Edge Config reads a month and
 * pauses the store when that's exceeded; at one read per 5 minutes, an instance makes about 288 a
 * day. Failed reads aren't cached, so a failing store is retried on each render.
 */
export const EDGE_CONFIG_TTL_MS = 300_000;

const cache = new Map<string, { at: number; values: Partial<Record<string, boolean>> }>();
// Reads still in flight, so renders that miss the cache together share one request.
const pending = new Map<string, Promise<Partial<Record<string, boolean>>>>();

/** The store's items URL, from a connection string like https://edge-config.vercel.com/<id>?token=<token>. */
function itemsUrl(connection: string): string | undefined {
  try {
    const url = new URL(connection);
    const token = url.searchParams.get('token');
    if (!token) return undefined;
    return `${url.origin}${url.pathname.replace(/\/$/, '')}/items?token=${encodeURIComponent(token)}`;
  } catch {
    return undefined;
  }
}

/**
 * One read, given up after `timeoutMs`: the fetch is aborted, and the read rejects even if `fetch`
 * ignores the abort. A read that never answers would otherwise stay pending and be shared by every
 * later render.
 */
async function readItems(url: string, fetchItems: typeof fetch, timeoutMs: number): Promise<Partial<Record<string, boolean>>> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Edge Config took longer than ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    return await Promise.race([readBody(url, fetchItems, controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function readBody(url: string, fetchItems: typeof fetch, signal: AbortSignal): Promise<Partial<Record<string, boolean>>> {
  const response = await fetchItems(url, { signal });
  if (!response.ok) throw new Error(`Edge Config answered ${response.status}`);
  const items: unknown = await response.json();
  if (typeof items !== 'object' || items === null || Array.isArray(items)) throw new Error('Edge Config answered no items object');
  return Object.fromEntries(Object.entries(items).filter(([, value]) => typeof value === 'boolean'));
}

/**
 * Flags from a Vercel Edge Config store (`EDGE_CONFIG`). Read server-side only, through `fetch` with
 * no SDK, and cached for `ttlMs`. A store that isn't configured reads as no flags. A failed, malformed
 * or slow read rejects, so `resolveFlags` skips it (falling through to env and defaults) and reports it.
 */
export function edgeConfigProvider(
  connection: string | undefined,
  options: { ttlMs?: number; timeoutMs?: number; fetch?: typeof fetch; now?: () => number } = {},
): FlagProvider {
  const ttlMs = options.ttlMs ?? EDGE_CONFIG_TTL_MS;
  const now = options.now ?? Date.now;
  const timeoutMs = options.timeoutMs ?? FLAG_PROVIDER_TIMEOUT_MS;
  return {
    name: 'edge-config',
    async read() {
      const url = connection ? itemsUrl(connection) : undefined;
      if (!url) return {};
      const cached = cache.get(url);
      if (cached && now() - cached.at < ttlMs) return cached.values;
      let read = pending.get(url);
      if (!read) {
        read = readItems(url, options.fetch ?? fetch, timeoutMs)
          .then(values => {
            cache.set(url, { at: now(), values });
            return values;
          })
          // A failure isn't cached, so the next render tries again; it rejects, so resolveFlags
          // skips this provider and reports it.
          .finally(() => pending.delete(url));
        pending.set(url, read);
      }
      return read;
    },
  };
}
