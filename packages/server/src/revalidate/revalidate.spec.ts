import type { FormRequest, FormResponse } from '../forms/handler';
import { cacheTagsFor, createRevalidateHandler, DEPLOY_HOOK_TIMEOUT_MS, postDeployHook, type RevalidatePayload } from './revalidate';

const SECRET = 'a-long-random-test-secret';
// Rest parameters, so an explicit `undefined` (no header, no secret) isn't replaced by a default.
const post = (body: unknown, ...auth: [authorization?: string]): FormRequest => {
  const authorization = auth.length ? auth[0] : `Bearer ${SECRET}`;
  return { method: 'POST', body, ip: '203.0.113.1', ...(authorization === undefined ? {} : { authorization }) };
};
const sanityPost = { source: 'sanity', type: 'blogPost', slug: 'hello' };

let invalidate: ReturnType<typeof vi.fn<(tags: string[]) => Promise<void>>>;
let responses: FormResponse[];
let redeploy: ReturnType<typeof vi.fn<() => Promise<void>>> | undefined;
const handle = async (request: FormRequest, ...configured: [secret?: string]) => {
  const secret = configured.length ? configured[0] : SECRET;
  const response = await createRevalidateHandler({ secret, invalidate, redeploy })(request);
  responses.push(response);
  return response;
};

beforeEach(() => {
  invalidate = vi.fn(async () => undefined);
  redeploy = vi.fn(async () => undefined);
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
    [{ source: 'github', repo: 'journal' }, []],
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

  it('redeploys for a GitHub push, since its projects are snapshotted at build time', async () => {
    const response = await handle(post({ source: 'github', repo: 'journal' }));
    expect(response).toMatchObject({ status: 200, body: { revalidated: [], redeployed: true } });
    expect(redeploy).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
  });

  it('answers a GitHub push with 503 when no redeploy is configured', async () => {
    redeploy = undefined;
    const response = await handle(post({ source: 'github', repo: 'journal' }));
    expect(response).toMatchObject({ status: 503, body: { error: 'Redeploy is not configured' } });
    expect(response.headers?.['Cache-Control']).toBe('private, no-store');
  });

  it('reports a failed redeploy', async () => {
    redeploy!.mockRejectedValue(new Error('Deploy hook answered 500'));
    const response = await handle(post({ source: 'github', repo: 'journal' }));
    expect(response).toMatchObject({ status: 502, body: { error: 'Unable to redeploy' } });
    expect(console.error).toHaveBeenCalledWith('Redeploy failed', 'journal', expect.any(Error));
  });

  it('never redeploys for a CMS change', async () => {
    await handle(post(sanityPost));
    expect(redeploy).not.toHaveBeenCalled();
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

describe('postDeployHook', () => {
  const HOOK = 'https://api.vercel.com/v1/integrations/deploy/prj_x/secret-part';

  it('POSTs to the hook with a timeout', async () => {
    const doFetch = vi.fn<typeof fetch>(async () => Response.json({ job: { id: 'j' } }, { status: 201 }));
    await postDeployHook(HOOK, doFetch);
    expect(doFetch).toHaveBeenCalledWith(HOOK, { method: 'POST', signal: expect.any(AbortSignal) });
    expect(DEPLOY_HOOK_TIMEOUT_MS).toBeLessThanOrEqual(10_000);
  });

  it('rejects on a non-2xx answer, without the secret URL in the message', async () => {
    const doFetch = vi.fn<typeof fetch>(async () => new Response('', { status: 404 }));
    const error = await postDeployHook(HOOK, doFetch).catch((e: Error) => e);
    expect(error).toEqual(new Error('Deploy hook answered 404'));
    expect((error as Error).message).not.toContain('secret-part');
  });

  it('rejects a request that fails, keeping the secret URL out of the error and its cause', async () => {
    const doFetch = vi.fn<typeof fetch>(async () => {
      throw new TypeError(`Failed to parse URL from ${HOOK}`);
    });
    const error = (await postDeployHook(HOOK, doFetch).catch((e: Error) => e)) as Error;
    expect(error).toEqual(new Error('Deploy hook request failed: TypeError'));
    expect(`${error.message} ${String(error.cause)} ${error.stack}`).not.toContain('secret-part');
  });
});
