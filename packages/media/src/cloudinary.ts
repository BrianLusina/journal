import { createHash } from 'node:crypto';

export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };
export const CLOUDINARY_TIMEOUT_MS = 5_000;

/** The Cloudinary config from `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`, if all are set. */
export function cloudinaryFromEnv(env: Record<string, string | undefined> = process.env): CloudinaryConfig | undefined {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;
  return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : undefined;
}

/**
 * Cloudinary's upload signature: the params sorted and joined as `k=v&…`, then the secret, as SHA-256
 * hex. Cloudinary validates SHA-1 or SHA-256; SHA-1 is only its SDKs' default.
 */
export function signParams(params: Record<string, string>, apiSecret: string): string {
  const payload = Object.keys(params)
    .sort()
    .map(key => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha256').update(payload + apiSecret).digest('hex');
}

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, '-')
    .split('/')
    .map(segment => segment.replace(/^-+|-+$/g, ''))
    .join('/');

/** An id that changes only when the image's bytes do: repo, path (no extension) and the blob's oid. */
export function stableImageId({ repo, path, oid }: { repo: string; path: string; oid: string }): string {
  return `github/${slug(repo)}/${slug(path.replace(/\.[^./]*$/, ''))}-${oid.slice(0, 12)}`;
}

export type IngestImage = {
  publicId: string;
  load: (signal: AbortSignal) => Promise<{ bytes: Uint8Array; contentType: string }>;
};
export type Ingest = (
  image: IngestImage,
  options?: { signal?: AbortSignal },
) => Promise<{ publicId: string; uploaded: boolean }>;

/**
 * Uploads images Cloudinary doesn't have yet. Ids are stable, so an id seen before (in this
 * instance, or already on Cloudinary) is never loaded or uploaded again. The caller's `signal`
 * cancels `load` and Cloudinary's requests, which also time out on their own.
 */
export function createIngest(
  config: CloudinaryConfig,
  deps: { fetch?: typeof fetch; now?: () => number } = {},
): Ingest {
  const doFetch = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const seen = new Set<string>();

  return async ({ publicId, load }, { signal } = {}) => {
    const requestSignal = () => AbortSignal.any([AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS), ...(signal ? [signal] : [])]);
    if (seen.has(publicId)) return { publicId, uploaded: false };

    const head = await doFetch(`https://res.cloudinary.com/${config.cloudName}/image/upload/${publicId}`, {
      method: 'HEAD',
      signal: requestSignal(),
    });
    if (head.status === 200) {
      seen.add(publicId);
      return { publicId, uploaded: false };
    }
    if (head.status !== 404) throw new Error(`Cloudinary upload failed: ${head.status}`);

    const { bytes, contentType } = await load(signal ?? new AbortController().signal);
    const timestamp = String(Math.floor(now() / 1000));
    const form = new FormData();
    form.append('file', new Blob([bytes], { type: contentType }));
    form.append('public_id', publicId);
    form.append('overwrite', 'false');
    form.append('timestamp', timestamp);
    form.append('api_key', config.apiKey);
    form.append('signature', signParams({ overwrite: 'false', public_id: publicId, timestamp }, config.apiSecret));

    const upload = await doFetch(`https://api.cloudinary.com/v1_1/${config.cloudName}/image/upload`, {
      method: 'POST',
      body: form,
      signal: requestSignal(),
    });
    if (!upload.ok) throw new Error(`Cloudinary upload failed: ${upload.status}`);
    seen.add(publicId);
    return { publicId, uploaded: true };
  };
}
