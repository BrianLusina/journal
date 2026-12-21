import type { FormRequest, FormResponse } from '../forms/handler';
import { cacheTagsFor, createRevalidateHandler, type RevalidatePayload } from './revalidate';

const SECRET = 'a-long-random-test-secret';
// Rest parameters, so an explicit `undefined` (no header, no secret) isn't replaced by a default.
const post = (body: unknown, ...auth: [authorization?: string]): FormRequest => {
  const authorization = auth.length ? auth[0] : `Bearer ${SECRET}`;
  return { method: 'POST', body, ip: '203.0.113.1', ...(authorization === undefined ? {} : { authorization }) };
};
const sanityPost = { source: 'sanity', type: 'blogPost', slug: 'hello' };

let invalidate: ReturnType<typeof vi.fn<(tags: string[]) => Promise<void>>>;
let responses: FormResponse[];
const handle = async (request: FormRequest, ...configured: [secret?: string]) => {
  const secret = configured.length ? configured[0] : SECRET;
  const response = await createRevalidateHandler({ secret, invalidate })(request);
  responses.push(response);
  return response;
};

beforeEach(() => {
  invalidate = vi.fn(async () => undefined);
  responses = [];
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('cacheTagsFor', () => {
  it.each<[RevalidatePayload, string[]]>([
    [{ source: 'sanity', type: 'blogPost' }, ['posts']],
    [{ source: 'sanity', type: 'author' }, ['posts']],
    [{ source: 'sanity', type: 'tag' }, ['posts']],
    [{ source: 'contentful', type: 'blogPost' }, ['posts']],
    // A post embeds its authors' Person fields.
    [{ source: 'contentful', type: 'person' }, ['posts']],
    [{ source: 'sanity', type: 'project' }, ['projects']],
    [{ source: 'sanity', type: 'profile' }, ['profile']],
    [{ source: 'sanity', type: 'experience' }, ['experience']],
    [{ source: 'sanity', type: 'siteSettings' }, ['site-settings']],
    [{ source: 'github', repo: 'journal' }, ['projects']],
    [{ source: 'sanity', type: 'sanity.imageAsset' }, []],
    [{ source: 'contentful', type: 'author' }, []],
    // Only Sanity's home content types count: a Contentful type named like them shows nothing.
    [{ source: 'contentful', type: 'profile' }, []],
  ])('%j → %j', (payload, tags) => expect(cacheTagsFor(payload)).toEqual(tags));
});

describe('createRevalidateHandler', () => {
  it('refuses methods other than POST', async () => {
    const response = await handle({ ...post(sanityPost), method: 'GET' });
    expect(response).toMatchObject({ status: 405, headers: { Allow: 'POST' } });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it.each([undefined, ''])('is closed when no secret is configured (%j)', async secret => {
    const response = await handle(post(sanityPost, 'Bearer '), secret);
    expect(response).toMatchObject({ status: 503, body: { error: 'Revalidation is not configured' } });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it.each([undefined, 'Bearer wrong', `Bearer ${SECRET}-and-more`, `Basic ${SECRET}`, SECRET])(
    'rejects a missing or wrong secret (%j)',
    async authorization => {
      const response = await handle(post(sanityPost, authorization));
      expect(response).toMatchObject({ status: 401, body: { error: 'Unauthorized' } });
      expect(invalidate).not.toHaveBeenCalled();
    },
  );

  it.each([
    {},
    { source: 'notion' },
    { source: 'github', repo: '../x' },
    { source: 'sanity', type: '' },
    'blogPost',
    undefined,
  ])('rejects an unknown payload (%j)', async body => {
    const response = await handle(post(body));
    expect(response).toMatchObject({ status: 400, body: { error: 'Invalid payload' } });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('accepts a slug of any length, which it never reads', async () => {
    const response = await handle(post({ source: 'sanity', type: 'blogPost', slug: 'x'.repeat(201) }));
    expect(response).toMatchObject({ status: 200, body: { revalidated: ['posts'] } });
  });

  it('invalidates the tags for a valid payload', async () => {
    const response = await handle(post(sanityPost));
    expect(response).toMatchObject({ status: 200, body: { revalidated: ['posts'] } });
    expect(invalidate).toHaveBeenCalledWith(['posts']);
    expect(console.info).toHaveBeenCalledWith('Revalidated', 'sanity', ['posts']);
  });

  it('invalidates projects for a GitHub push', async () => {
    const response = await handle(post({ source: 'github', repo: 'journal' }));
    expect(response).toMatchObject({ status: 200, body: { revalidated: ['projects'] } });
    expect(invalidate).toHaveBeenCalledWith(['projects']);
  });

  it('answers an unknown document type without invalidating', async () => {
    const response = await handle(post({ source: 'sanity', type: 'sanity.imageAsset' }));
    expect(response).toMatchObject({ status: 200, body: { revalidated: [] } });
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('reports a failed invalidation', async () => {
    invalidate.mockRejectedValue(new Error('purge API down'));
    const response = await handle(post(sanityPost));
    expect(response).toMatchObject({ status: 502, body: { error: 'Unable to revalidate' } });
    expect(console.error).toHaveBeenCalledWith('Revalidation failed', ['posts'], expect.any(Error));
  });

  it('is never cached', async () => {
    await handle({ ...post(sanityPost), method: 'GET' });
    await handle(post(sanityPost), '');
    await handle(post(sanityPost, 'Bearer wrong'));
    await handle(post({}));
    await handle(post(sanityPost));
    invalidate.mockRejectedValue(new Error('down'));
    await handle(post(sanityPost));
    expect(responses.map(r => r.status)).toEqual([405, 503, 401, 400, 200, 502]);
    for (const response of responses) expect(response.headers?.['Cache-Control']).toBe('private, no-store');
  });
});
