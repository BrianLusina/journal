import type { CMSAdapter } from './adapter';
import { loadFeaturedPosts, selectFeatured } from './featured';
import type { CMSPageRequest, UnifiedPost } from './types';

const id = (item: string) => item;

describe('selectFeatured', () => {
  it('takes flagged items first, in the order given', () => {
    expect(selectFeatured(['b', 'a'], ['a', 'b', 'c'], 2, id)).toEqual(['b', 'a']);
  });

  it('fills with newest items not already taken', () => {
    expect(selectFeatured(['b'], ['a', 'b', 'c'], 3, id)).toEqual(['b', 'a', 'c']);
  });

  it('returns only count items when more are flagged', () => {
    expect(selectFeatured(['a', 'b', 'c'], ['d'], 2, id)).toEqual(['a', 'b']);
  });

  it('returns fewer than count when both lists run out', () => {
    expect(selectFeatured(['a'], ['a', 'b'], 5, id)).toEqual(['a', 'b']);
  });

  it('returns nothing for a count of 0', () => {
    expect(selectFeatured(['a'], ['b'], 0, id)).toEqual([]);
  });
});

const post = (postId: string, source: UnifiedPost['source'] = 'notion'): UnifiedPost => ({
  id: postId,
  source,
  title: postId,
  slug: postId,
  publishDate: '2026-01-01T00:00:00.000Z',
  tags: [],
  authors: [],
});

/** A source that answers flagged queries and plain queries from separate lists, recording requests. */
function fakeAdapter(flagged: UnifiedPost[] | Error, newest: UnifiedPost[] | Error) {
  const requests: CMSPageRequest[] = [];
  const adapter = {
    getPosts: async (request: CMSPageRequest) => {
      requests.push(request);
      const result = request.featured ? flagged : newest;
      if (result instanceof Error) throw result;
      return { items: result.slice(0, request.limit), nextCursor: null };
    },
  } as unknown as CMSAdapter;
  return { adapter, requests };
}

describe('loadFeaturedPosts', () => {
  it('combines the flagged and newest feeds', async () => {
    const { adapter, requests } = fakeAdapter([post('b')], [post('a'), post('b'), post('c')]);
    const { items, errors } = await loadFeaturedPosts([adapter], 3);
    expect(items.map(p => p.id)).toEqual(['b', 'a', 'c']);
    expect(errors).toEqual([]);
    expect(requests.map(r => r.featured).sort()).toEqual([true, undefined]);
  });

  it('keys posts by source and id', async () => {
    const { adapter } = fakeAdapter([post('x', 'notion')], [post('x', 'sanity')]);
    const { items } = await loadFeaturedPosts([adapter], 2);
    expect(items.map(p => `${p.source}:${p.id}`)).toEqual(['notion:x', 'sanity:x']);
  });

  it('fills from the newest when the flagged feed rejects', async () => {
    const boom = new Error('no featured field');
    const { adapter } = fakeAdapter(boom, [post('a'), post('b')]);
    const { items, errors } = await loadFeaturedPosts([adapter], 2);
    expect(items.map(p => p.id)).toEqual(['a', 'b']);
    expect(errors).toEqual([boom]);
  });

  it('reports source errors from either feed', async () => {
    const flaggedBoom = new Error('flagged failed');
    const newestBoom = new Error('newest failed');
    const ok = fakeAdapter([post('a')], [post('b')]).adapter;
    const bad = fakeAdapter(flaggedBoom, newestBoom).adapter;
    const { items, errors } = await loadFeaturedPosts([ok, bad], 2);
    expect(items.map(p => p.id)).toEqual(['a', 'b']);
    expect(errors).toEqual([flaggedBoom, newestBoom]);
  });

  it('rejects only when both feeds reject', async () => {
    const { adapter } = fakeAdapter(new Error('one'), new Error('two'));
    await expect(loadFeaturedPosts([adapter], 2)).rejects.toThrow();
  });
});
