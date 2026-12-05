import { loadRegistry } from './registry';
import { contactUrl, siteLinks } from './links';

const registry = loadRegistry({});
const hrefs = (from: Parameters<typeof siteLinks>[0]) => siteLinks(from, registry).map(({ id, label, href }) => [id, label, href]);

describe('siteLinks', () => {
  it('links each site in the page’s environment', () => {
    expect(hrefs({ env: 'production', origin: 'https://folio.brianlusina.com' })).toEqual([
      ['home', 'Home', 'https://brianlusina.com/'],
      ['folio', 'Folio', 'https://folio.brianlusina.com/'],
      ['blog', 'Blog', 'https://blog.brianlusina.com/'],
    ]);
    expect(hrefs({ env: 'staging', origin: 'https://staging.brianlusina.com' })).toEqual([
      ['home', 'Home', 'https://staging.brianlusina.com/'],
      ['folio', 'Folio', 'https://staging.folio.brianlusina.com/'],
      ['blog', 'Blog', 'https://staging.blog.brianlusina.com/'],
    ]);
    expect(hrefs({ env: 'preview', origin: 'https://yggdrasil-x.vercel.app' })).toEqual([
      ['home', 'Home', 'https://yggdrasil-x.vercel.app/?site=home'],
      ['folio', 'Folio', 'https://yggdrasil-x.vercel.app/?site=folio'],
      ['blog', 'Blog', 'https://staging.blog.brianlusina.com/'],
    ]);
  });
});

describe('contactUrl', () => {
  it('always points at home', () => {
    expect(contactUrl({ env: 'production', origin: 'https://folio.brianlusina.com' }, registry)).toBe(
      'https://brianlusina.com/contact',
    );
    expect(contactUrl({ env: 'preview', origin: 'https://yggdrasil-x.vercel.app' }, registry)).toBe(
      'https://yggdrasil-x.vercel.app/contact?site=home',
    );
  });
});
