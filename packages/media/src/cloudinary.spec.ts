import { cloudinaryFromEnv, createIngest, signParams, stableImageId, type CloudinaryConfig } from './cloudinary';

const config: CloudinaryConfig = { cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' };
const NOW = 1_700_000_000_000;
const image = (publicId = 'github/app/cover-0123456789ab') => ({
  publicId,
  load: vi.fn(async (_signal: AbortSignal) => ({ bytes: new Uint8Array([1, 2, 3]), contentType: 'image/png' })),
});
const respond = (...statuses: number[]) => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  statuses.forEach(status => fetch.mockResolvedValueOnce(new Response(status === 404 ? null : '{}', { status })));
  return fetch;
};

describe('signParams', () => {
  // Cloudinary's documented example, signed with SHA-256 (its servers accept SHA-1 or SHA-256). The SHA-1
  // digest of the same payload is the docs' bfd09f95f331f558cbd1320e67aa8d488770583e.
  it("signs Cloudinary's documented example with SHA-256", () =>
    expect(
      signParams(
        { eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: '1315060510' },
        'abcd',
      ),
    ).toBe('cc927e1290f9e3ae4c1a741eda21a4630b4ce80f9ce0bc0296337d25cf40f91e'));
});

describe('stableImageId', () => {
  it('derives a stable id from repo, path and blob', () => {
    expect(stableImageId({ repo: 'Private-App', path: 'docs/img/Cover Shot.png', oid: '0123456789abcdef0123' })).toBe(
      'github/private-app/docs/img/cover-shot-0123456789ab',
    );
    expect(stableImageId({ repo: 'a', path: 'x.png', oid: 'ffffffffffff0000' })).not.toBe(
      stableImageId({ repo: 'a', path: 'x.png', oid: 'eeeeeeeeeeee0000' }),
    );
  });

  it('trims dashes at the ends of each path segment', () =>
    expect(stableImageId({ repo: 'app', path: ' (draft)/--Logo!.svg', oid: 'abcdefabcdef' })).toBe(
      'github/app/draft/logo-abcdefabcdef',
    ));
});

describe('cloudinaryFromEnv', () => {
  const all = { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret' };

  it('reads its config only when all three variables are set', () => {
    expect(cloudinaryFromEnv({})).toBeUndefined();
    for (const missing of Object.keys(all)) {
      expect(cloudinaryFromEnv({ ...all, [missing]: undefined })).toBeUndefined();
      expect(cloudinaryFromEnv({ ...all, [missing]: '' })).toBeUndefined();
    }
    expect(cloudinaryFromEnv(all)).toEqual(config);
  });
});

describe('createIngest', () => {
  it('does not load or upload an image Cloudinary already has', async () => {
    const fetch = respond(200);
    const img = image();
    await expect(createIngest(config, { fetch, now: () => NOW })(img)).resolves.toEqual({
      publicId: img.publicId,
      uploaded: false,
    });
    expect(img.load).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe(`https://res.cloudinary.com/demo/image/upload/${img.publicId}`);
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'HEAD' });
    expect(fetch.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('uploads a missing image under its id, signed', async () => {
    const fetch = respond(404, 200);
    const img = image();
    await expect(createIngest(config, { fetch, now: () => NOW })(img)).resolves.toEqual({
      publicId: img.publicId,
      uploaded: true,
    });
    expect(img.load).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[1];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo/image/upload');
    expect(init).toMatchObject({ method: 'POST' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    const form = init?.body as FormData;
    const timestamp = String(NOW / 1000);
    expect(form.get('public_id')).toBe(img.publicId);
    expect(form.get('overwrite')).toBe('false');
    expect(form.get('api_key')).toBe('key');
    expect(form.get('timestamp')).toBe(timestamp);
    expect(form.get('signature')).toBe(
      signParams({ overwrite: 'false', public_id: img.publicId, timestamp }, 'secret'),
    );
    const file = form.get('file') as Blob;
    expect(file.type).toBe('image/png');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('makes no request for an id it has already handled', async () => {
    const fetch = respond(200);
    const ingest = createIngest(config, { fetch, now: () => NOW });
    await ingest(image());
    const calls = fetch.mock.calls.length;
    await expect(ingest(image())).resolves.toEqual({ publicId: image().publicId, uploaded: false });
    expect(fetch).toHaveBeenCalledTimes(calls);
  });

  it('rejects when the upload fails', async () => {
    await expect(createIngest(config, { fetch: respond(404, 500), now: () => NOW })(image())).rejects.toThrow(
      /Cloudinary upload failed: 500/,
    );
  });

  it('rejects when the existence check fails', async () => {
    const img = image();
    await expect(createIngest(config, { fetch: respond(401), now: () => NOW })(img)).rejects.toThrow(
      /Cloudinary upload failed: 401/,
    );
    expect(img.load).not.toHaveBeenCalled();
  });

  it("passes the caller's signal to load and to its own requests", async () => {
    const fetch = respond(404, 200);
    const img = image();
    const controller = new AbortController();
    await createIngest(config, { fetch, now: () => NOW })(img, { signal: controller.signal });

    controller.abort();

    expect(img.load.mock.calls[0][0].aborted).toBe(true);
    expect(fetch.mock.calls.map(([, init]) => init?.signal?.aborted)).toEqual([true, true]);
  });

  it('still times out its own requests without a caller signal', async () => {
    const fetch = respond(404, 200);
    const img = image();
    await createIngest(config, { fetch, now: () => NOW })(img);

    expect(fetch.mock.calls.map(([, init]) => init?.signal)).toEqual([expect.any(AbortSignal), expect.any(AbortSignal)]);
    expect(img.load.mock.calls[0][0].aborted).toBe(false);
  });
});
