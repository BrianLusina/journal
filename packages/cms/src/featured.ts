import type { CMSAdapter } from './adapter';
import { createMergedFeed } from './aggregator';
import type { UnifiedPost } from './types';

/**
 * The flagged items in the order given, then the newest items not already taken, up to `count`.
 */
export function selectFeatured<T>(
  flagged: readonly T[],
  newest: readonly T[],
  count: number,
  key: (item: T) => string,
): T[] {
  const taken = new Set<string>();
  const selected: T[] = [];
  for (const item of [...flagged, ...newest]) {
    if (selected.length >= count) break;
    if (taken.has(key(item))) continue;
    taken.add(key(item));
    selected.push(item);
  }
  return selected;
}

const asError = (reason: unknown) => (reason instanceof Error ? reason : new Error(String(reason)));

/**
 * `count` posts: the flagged ones, newest first, filled with the newest. A source without the
 * `featured` field rejects the flagged query and so only contributes to the fill. Rejects only
 * when both feeds fail.
 */
export async function loadFeaturedPosts(
  adapters: CMSAdapter[],
  count: number,
): Promise<{ items: UnifiedPost[]; errors: Error[] }> {
  const [flagged, newest] = await Promise.allSettled([
    createMergedFeed(adapters, { featured: true }).load(count),
    createMergedFeed(adapters).load(count),
  ]);
  if (flagged.status === 'rejected' && newest.status === 'rejected') throw asError(newest.reason);

  const errors: Error[] = [];
  for (const result of [flagged, newest]) {
    if (result.status === 'rejected') errors.push(asError(result.reason));
    else errors.push(...result.value.errors);
  }
  const items = selectFeatured(
    flagged.status === 'fulfilled' ? flagged.value.items : [],
    newest.status === 'fulfilled' ? newest.value.items : [],
    count,
    post => `${post.source}:${post.id}`,
  );
  return { items, errors };
}
