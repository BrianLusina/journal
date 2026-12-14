import { imageUrl, type ImageLocator, type ImageRef } from './ref';

const cld = (locator: ImageLocator): ImageRef => ({ id: 'x', alt: 'x', locator });

describe('imageUrl', () => {
  it('builds an uploaded image URL', () =>
    expect(
      imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'github/app/cover-0123456789ab' }), { width: 800 }),
    ).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800/github/app/cover-0123456789ab'));

  it('omits the width when none is asked for', () =>
    expect(imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'a' }))).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/a',
    ));

  it('uses the asked format', () =>
    expect(imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'a' }), { format: 'webp' })).toContain(
      '/f_webp,q_auto/',
    ));

  it('builds a fetch URL with the source encoded', () =>
    expect(
      imageUrl(
        cld({
          kind: 'cloudinary-fetch',
          cloudName: 'demo',
          source: 'https://raw.githubusercontent.com/BrianLusina/app/abc/docs/a b.png',
        }),
        { width: 800 },
      ),
    ).toBe(
      'https://res.cloudinary.com/demo/image/fetch/f_auto,q_auto,w_800/https%3A%2F%2Fraw.githubusercontent.com%2FBrianLusina%2Fapp%2Fabc%2Fdocs%2Fa%20b.png',
    ));

  it('sizes a Sanity image on its CDN', () =>
    expect(imageUrl(cld({ kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/x-100x50.png' }), { width: 800 })).toBe(
      'https://cdn.sanity.io/images/p/d/x-100x50.png?auto=format&w=800',
    ));

  it('asks Sanity for a named format', () =>
    expect(imageUrl(cld({ kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/x.png' }), { format: 'webp' })).toBe(
      'https://cdn.sanity.io/images/p/d/x.png?fm=webp',
    ));

  it('lets Sanity negotiate AVIF, which its fm parameter does not take', () =>
    expect(imageUrl(cld({ kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/x.png' }), { format: 'avif' })).toBe(
      'https://cdn.sanity.io/images/p/d/x.png?auto=format',
    ));

  it('replaces the parameters a Sanity URL already has, keeping the others', () =>
    expect(
      imageUrl(cld({ kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/x.png?w=40&fm=png&rect=0,0,10,10' }), {
        width: 80,
      }),
    ).toBe('https://cdn.sanity.io/images/p/d/x.png?rect=0%2C0%2C10%2C10&auto=format&w=80'));

  it('returns a remote URL unchanged', () =>
    expect(imageUrl(cld({ kind: 'remote', url: 'https://x.dev/a.png' }), { width: 800 })).toBe('https://x.dev/a.png'));

  it.each([0, -1, 1.5])('refuses width %s', width =>
    expect(() => imageUrl(cld({ kind: 'remote', url: 'u' }), { width })).toThrow(RangeError));
});
