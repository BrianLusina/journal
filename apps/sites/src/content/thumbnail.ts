import { createHash } from 'node:crypto';
import type { UnifiedPost } from '@brianlusina/cms';
import { imageUrl } from '@brianlusina/media';
import type { Ingest } from '@brianlusina/media/server';

const WIDTH = 640;
const FETCH_TIMEOUT_MS = 5_000;

/**
 * A card's thumbnail URL. Notion's hosted files are signed URLs that expire within the hour, so
 * they go through Cloudinary under an id taken from the path (the signature changes, the file
 * doesn't); without Cloudinary they're dropped. Every other URL is stable and used as is.
 */
export function createThumbnailResolver(
  cloudinary?: { cloudName: string; ingest: Ingest },
): (post: UnifiedPost) => Promise<string | undefined> {
  return async post => {
    const source = post.thumbnail?.url;
    if (!source) return undefined;
    const url = new URL(source);
    if (!url.searchParams.has('X-Amz-Signature')) return source;
    if (!cloudinary) return undefined;

    const publicId = `notion/${createHash('sha256')
      .update(url.origin + url.pathname)
      .digest('hex')
      .slice(0, 16)}`;
    try {
      await cloudinary.ingest({
        publicId,
        load: async () => {
          const response = await fetch(source, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
          if (!response.ok) throw new Error(`Notion image fetch failed: ${response.status}`);
          return {
            bytes: new Uint8Array(await response.arrayBuffer()),
            contentType: response.headers.get('content-type') ?? 'image/png',
          };
        },
      });
      return imageUrl(
        { id: publicId, alt: '', locator: { kind: 'cloudinary', cloudName: cloudinary.cloudName, publicId } },
        { width: WIDTH },
      );
    } catch (error) {
      console.error(`Home thumbnail: could not ingest the image of post ${post.id}`, error);
      return undefined;
    }
  };
}
