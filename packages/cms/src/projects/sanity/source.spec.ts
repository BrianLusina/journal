import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { sanityProjectSource } from './source';

const projects: unknown = JSON.parse(readFileSync(resolve(__dirname, '../__fixtures__/sanity/projects.json'), 'utf8'));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv('SANITY_PROJECT_ID', 'proj');
  vi.stubEnv('SANITY_API_TOKEN', 'test-token');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockResolvedValue(Response.json({ result: projects }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('sanityProjectSource', () => {
  it('is the sanity source', () => expect(sanityProjectSource.source).toBe('sanity'));

  it('maps a project with its cover and body', async () => {
    const { items } = await sanityProjectSource.getProjects();
    const [ledger] = items;
    expect(ledger).toMatchObject({
      id: 'sanity:p1',
      source: 'sanity',
      slug: 'ledger',
      kind: 'work',
      stack: ['Go', 'Postgres'],
      featured: true,
      order: 2,
      draft: false,
      lastReviewed: '2026-11-01',
      updatedAt: '2026-11-01T00:00:00.000Z',
      links: { live: 'https://ledger.example.com' },
    });
    expect(ledger.links).not.toHaveProperty('docs');
    expect(ledger.repo).toBeUndefined();
    expect(ledger.cover).toEqual({
      id: 'sanity:p1:cover',
      alt: 'Ledger',
      width: 1600,
      height: 900,
      locator: { kind: 'sanity', url: 'https://cdn.sanity.io/images/proj/production/cover-1600x900.png' },
    });
    expect(ledger.bodyHtml).toContain('<h2>How it works</h2>');
    expect(ledger.bodyHtml).toContain('href="https://example.com/spec"');
    expect(ledger.bodyHtml).not.toContain('docs/setup.md');
    expect(ledger.bodyHtml).toContain('the setup');
    expect(ledger.bodyHtml).toContain('src="https://cdn.sanity.io/images/proj/production/diagram-800x600.png?auto=format&amp;w=1200"');
  });

  it('reports an invalid document and lists the rest', async () => {
    const { items, errors } = await sanityProjectSource.getProjects();
    expect(items.map(p => p.id)).toEqual(['sanity:p1']);
    expect(errors).toHaveLength(1);
    expect(errors[0].message).toMatch(/^sanity:p2: \/kind must be equal/);
  });

  it('queries published projects with a slug, ignoring preview', async () => {
    await sanityProjectSource.getProjects({ preview: true });
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('query')).toContain('*[_type == "project" && defined(slug.current)]');
    expect(url.searchParams.get('perspective')).toBe('published');
  });

  it('rejects when Sanity fails', async () => {
    fetchMock.mockResolvedValue(new Response('', { status: 500 }));
    await expect(sanityProjectSource.getProjects()).rejects.toThrow('Sanity query failed: 500');
  });

  it('lists nothing when Sanity is not configured', async () => {
    vi.stubEnv('SANITY_API_TOKEN', '');
    await expect(sanityProjectSource.getProjects()).resolves.toEqual({ items: [], errors: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
