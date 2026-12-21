import { createHash } from 'node:crypto';
import type { UnifiedPost } from '@brianlusina/cms';
import type { Ingest } from '@brianlusina/media/server';
import { createThumbnailResolver } from './thumbnail';

const post = (url?: string) => ({ id: 'p1', thumbnail: url ? { url } : undefined }) as UnifiedPost;
const path = 'https://prod-files-secure.s3.us-west-2.amazonaws.com/ws/abc/cover.png';
const signed = (signature: string) => `${path}?X-Amz-Signature=${signature}&X-Amz-Expires=3600`;
const id = `notion/${createHash('sha256').update(path).digest('hex').slice(0, 16)}`;

describe('createThumbnailResolver', () => {
  it('uses a Contentful or Sanity thumbnail as is', async () => {
    const resolve = createThumbnailResolver({ cloudName: 'demo', ingest: vi.fn() });

    expect(await resolve(post('https://images.ctfassets.net/a/b.png'))).toBe('https://images.ctfassets.net/a/b.png');
    expect(await resolve(post())).toBeUndefined();
  });

  it('uses an unsigned Notion URL as is', async () => {
    const ingest = vi.fn();
    const url = 'https://example.com/cover.png';

    expect(await createThumbnailResolver({ cloudName: 'demo', ingest })(post(url))).toBe(url);
    expect(ingest).not.toHaveBeenCalled();
  });

  it('ingests a signed Notion URL under an id from its path', async () => {
    const ingest = vi.fn<Ingest>(async ({ publicId }) => ({ publicId, uploaded: true }));
    const resolve = createThumbnailResolver({ cloudName: 'demo', ingest });

    const first = await resolve(post(signed('one')));
    const second = await resolve(post(signed('two')));

    expect(first).toBe(`https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640/${id}`);
    expect(second).toBe(first);
    expect(ingest.mock.calls.map(([image]) => image.publicId)).toEqual([id, id]);
  });

  it('loads the signed URL when ingesting', async () => {
    const ingest = vi.fn<Ingest>(async ({ publicId }) => ({ publicId, uploaded: true }));
    await createThumbnailResolver({ cloudName: 'demo', ingest })(post(signed('one')));
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(new Uint8Array([1, 2]), { headers: { 'content-type': 'image/png' } }));

    const loaded = await ingest.mock.calls[0][0].load(new AbortController().signal);

    expect(fetchMock).toHaveBeenCalledWith(signed('one'), expect.anything());
    expect(loaded).toEqual({ bytes: new Uint8Array([1, 2]), contentType: 'image/png' });
    fetchMock.mockRestore();
  });

  it('fails the load when the signed URL does not answer', async () => {
    const ingest = vi.fn<Ingest>(async ({ publicId }) => ({ publicId, uploaded: true }));
    await createThumbnailResolver({ cloudName: 'demo', ingest })(post(signed('one')));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 403 }));

    await expect(ingest.mock.calls[0][0].load(new AbortController().signal)).rejects.toThrow('403');
    fetchMock.mockRestore();
  });

  it.each([
    ['another host', 'http://127.0.0.1:8080/cover.png?X-Amz-Signature=a'],
    ['a look-alike host', 'https://prod-files-secure.s3.us-west-2.amazonaws.com.evil.test/c.png?X-Amz-Signature=a'],
    ['plain http', 'http://prod-files-secure.s3.us-west-2.amazonaws.com/ws/c.png?X-Amz-Signature=a'],
  ])('never fetches a signed URL on %s, using it as is', async (_, url) => {
    const ingest = vi.fn();

    expect(await createThumbnailResolver({ cloudName: 'demo', ingest })(post(url))).toBe(url);
    expect(ingest).not.toHaveBeenCalled();
  });

  it('refuses redirects when loading', async () => {
    const ingest = vi.fn<Ingest>(async ({ publicId }) => ({ publicId, uploaded: true }));
    await createThumbnailResolver({ cloudName: 'demo', ingest })(post(signed('one')));
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Uint8Array([1])));

    await ingest.mock.calls[0][0].load(new AbortController().signal);

    expect(fetchMock).toHaveBeenCalledWith(signed('one'), expect.objectContaining({ redirect: 'error' }));
    fetchMock.mockRestore();
  });

  it("aborts the image fetch when the caller's signal aborts", async () => {
    const ingest = vi.fn<Ingest>(async (image, options) => {
      await image.load(options?.signal ?? new AbortController().signal);
      return { publicId: image.publicId, uploaded: true };
    });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (_url, init) => {
        init?.signal?.throwIfAborted();
        return new Response(new Uint8Array([1]));
      },
    );
    const controller = new AbortController();
    controller.abort();

    await expect(
      createThumbnailResolver({ cloudName: 'demo', ingest })(post(signed('one')), controller.signal),
    ).rejects.toThrow();
    expect(fetchMock.mock.calls[0][1]?.signal?.aborted).toBe(true);
    fetchMock.mockRestore();
  });

  it('drops a signed Notion URL without Cloudinary', async () => {
    expect(await createThumbnailResolver()(post(signed('one')))).toBeUndefined();
  });

  it('rejects when ingest fails, so the caller can degrade the page', async () => {
    const ingest = vi.fn().mockRejectedValue(new Error('boom'));

    await expect(createThumbnailResolver({ cloudName: 'demo', ingest })(post(signed('one')))).rejects.toThrow('boom');
  });
});
