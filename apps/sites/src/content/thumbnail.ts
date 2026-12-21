import { createHash } from 'node:crypto';
import type { UnifiedPost } from '@brianlusina/cms';
import { imageUrl } from '@brianlusina/media';
import type { Ingest } from '@brianlusina/media/server';

const WIDTH = 640;
const FETCH_TIMEOUT_MS = 5_000;
/** Where Notion keeps uploaded files. The server fetches nothing else. */
const NOTION_FILE_HOST = 'prod-files-secure.s3.us-west-2.amazonaws.com';

const isNotionFile = (url: URL) =>
  url.protocol === 'https:' && url.hostname === NOTION_FILE_HOST && url.searchParams.has('X-Amz-Signature');

/**
 * A card's thumbnail URL. Notion's hosted files are signed URLs that expire within the hour, so
 * they go through Cloudinary under an id taken from the path (the signature changes, the file
 * doesn't); without Cloudinary they're dropped. Every other URL is stable and used as is: only
 * Notion's own file host is fetched server-side, over HTTPS, without following redirects. Rejects
 * when the ingest fails, or when `signal` aborts (which cancels the image fetch), so the caller can
 * mark the page degraded.
 */
export function createThumbnailResolver(
  cloudinary?: { cloudName: string; ingest: Ingest },
): (post: UnifiedPost, signal?: AbortSignal) => Promise<string | undefined> {
  return async (post, signal) => {
    const source = post.thumbnail?.url;
    if (!source) return undefined;
    const url = new URL(source);
    if (!isNotionFile(url)) return source;
    if (!cloudinary) return undefined;

    const publicId = `notion/${createHash('sha256')
      .update(url.origin + url.pathname)
      .digest('hex')
      .slice(0, 16)}`;
    await cloudinary.ingest(
      {
        publicId,
        load: async loadSignal => {
          const response = await fetch(source, {
            redirect: 'error',
            signal: AbortSignal.any([loadSignal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
          });
          if (!response.ok) throw new Error(`Notion image fetch failed: ${response.status}`);
          return {
            bytes: new Uint8Array(await response.arrayBuffer()),
            contentType: response.headers.get('content-type') ?? 'image/png',
          };
        },
      },
      { signal },
    );
    return imageUrl(
      { id: publicId, alt: '', locator: { kind: 'cloudinary', cloudName: cloudinary.cloudName, publicId } },
      { width: WIDTH },
    );
  };
}
