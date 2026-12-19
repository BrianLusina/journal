/** Where an image's bytes live, which decides how it is delivered. */
export type ImageLocator =
  /** Uploaded to Cloudinary (a private repo's image, ingested under a stable id). */
  | { kind: 'cloudinary'; cloudName: string; publicId: string }
  /** A public URL that Cloudinary fetches, caches and transforms (a public repo's image, pinned to a commit). */
  | { kind: 'cloudinary-fetch'; cloudName: string; source: string }
  /** On Sanity's CDN, which resizes it. */
  | { kind: 'sanity'; url: string }
  /** Served as is from its own host: an absolute image URL, or a public repo's image when Cloudinary isn't configured. */
  | { kind: 'remote'; url: string };

export type ImageRef = { id: string; alt: string; width?: number; height?: number; locator: ImageLocator };
export type ImageFormat = 'auto' | 'webp' | 'avif' | 'jpg' | 'png';

/** The URL to render `ref` at, resized to `width` (CSS pixels) and in `format` where its host can. */
export function imageUrl(ref: ImageRef, options: { width?: number; format?: ImageFormat } = {}): string {
  const { width, format } = options;
  if (width !== undefined && !(Number.isInteger(width) && width > 0)) {
    throw new RangeError(`Image width must be a positive integer, not ${width}`);
  }
  const { locator } = ref;
  const transforms = [`f_${format ?? 'auto'}`, 'q_auto', ...(width ? [`w_${width}`] : [])].join(',');
  switch (locator.kind) {
    case 'cloudinary':
      return `https://res.cloudinary.com/${locator.cloudName}/image/upload/${transforms}/${locator.publicId}`;
    case 'cloudinary-fetch':
      return `https://res.cloudinary.com/${locator.cloudName}/image/fetch/${transforms}/${encodeURIComponent(locator.source)}`;
    case 'sanity': {
      // Set, not appended: a parameter the URL already has would otherwise win. Sanity's `fm` doesn't
      // take AVIF, which it serves only through `auto=format`.
      const url = new URL(locator.url);
      for (const key of ['auto', 'fm', 'w']) url.searchParams.delete(key);
      if (!format || format === 'auto' || format === 'avif') url.searchParams.set('auto', 'format');
      else url.searchParams.set('fm', format);
      if (width) url.searchParams.set('w', String(width));
      return url.toString();
    }
    case 'remote':
      return locator.url;
  }
}
