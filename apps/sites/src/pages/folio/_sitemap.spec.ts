import type { APIContext } from 'astro';
import { CACHE_TAGS } from '@brianlusina/server';
import { loadFolio } from '../../content/folio';
import { GET } from './sitemap.xml';

vi.mock('../../content/folio', () => ({ loadFolio: vi.fn(), folioDepsFromEnv: vi.fn(() => ({})) }));

const folio = (slugs: string[], degraded = false) =>
  vi.mocked(loadFolio).mockResolvedValue({
    projects: slugs.map(slug => ({ slug })) as never,
    complete: !degraded,
    degraded,
  });

const get = async (locals: App.Locals = {}) => {
  const response = (await GET({ locals } as APIContext)) as Response;
  return { locals, xml: await response.text(), response };
};

describe('GET /sitemap.xml (folio)', () => {
  it('lists each published project', async () => {
    folio(['alpha', 'beta']);
    const { xml, response, locals } = await get();

    expect(response.headers.get('Content-Type')).toBe('application/xml; charset=utf-8');
    expect(xml).toContain('/projects/alpha</loc>');
    expect(xml).toContain('/projects/beta</loc>');
    expect(locals.cacheTags).toEqual([CACHE_TAGS.projects]);
    expect(locals.contentDegraded).toBeFalsy();
  });

  it('encodes each slug in its path', async () => {
    folio(['my app']);
    const { xml } = await get();

    expect(xml).toContain('/projects/my%20app</loc>');
  });

  it('leaves out drafts', async () => {
    // loadFolio already drops drafts, so a draft never reaches the route.
    folio(['alpha']);
    const { xml } = await get();

    expect(xml).not.toContain('draft');
    expect(xml.match(/\/projects\//g)).toHaveLength(1);
  });

  it('marks the response degraded when projects are incomplete', async () => {
    folio([], true);
    const { locals } = await get();

    expect(locals.contentDegraded).toBe(true);
  });

  it('never clears an existing degraded flag', async () => {
    folio(['alpha']);
    const { locals } = await get({ contentDegraded: true });

    expect(locals.contentDegraded).toBe(true);
  });
});
