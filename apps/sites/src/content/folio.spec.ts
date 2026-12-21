import type { UnifiedProject } from '@brianlusina/cms/projects';
import { CONTENT_TIMEOUT_MS } from './timeout';
import { loadFolio, type FolioDeps } from './folio';

const published = { id: 'a', slug: 'a', draft: false } as UnifiedProject;
const draft = { id: 'b', slug: 'b', draft: true } as UnifiedProject;

const deps = (over: Partial<FolioDeps> = {}): FolioDeps => ({
  loadProjects: async () => ({ items: [published], errors: [], sourceErrors: [] }),
  ...over,
});

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('loadFolio', () => {
  it('leaves out drafts', async () => {
    const folio = await loadFolio(deps({ loadProjects: async () => ({ items: [published, draft], errors: [], sourceErrors: [] }) }));

    expect(folio.projects).toEqual([published]);
  });

  it('reports a project whose slug is reserved, and leaves it out without degrading', async () => {
    const reserved = { id: 'c', slug: 'OSS', draft: false } as UnifiedProject;

    const folio = await loadFolio(deps({ loadProjects: async () => ({ items: [published, reserved], errors: [], sourceErrors: [] }) }));

    expect(folio).toEqual({ projects: [published], complete: true, degraded: false });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('OSS'));
  });

  it('is complete and not degraded when every source loads', async () => {
    await expect(loadFolio(deps())).resolves.toEqual({ projects: [published], complete: true, degraded: false });
  });

  it('is incomplete and degraded when a source failed', async () => {
    const error = new Error('github down');

    const folio = await loadFolio(deps({ loadProjects: async () => ({ items: [published], errors: [], sourceErrors: [error] }) }));

    expect(folio).toEqual({ projects: [published], complete: false, degraded: true });
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('is empty, incomplete and degraded when the load rejects', async () => {
    const folio = await loadFolio(deps({ loadProjects: async () => Promise.reject(new Error('down')) }));

    expect(folio).toEqual({ projects: [], complete: false, degraded: true });
  });

  it('is empty, incomplete and degraded when the load exceeds the budget', async () => {
    vi.useFakeTimers();
    try {
      const pending = loadFolio(deps({ loadProjects: () => new Promise<never>(() => {}) }));
      await vi.advanceTimersByTimeAsync(CONTENT_TIMEOUT_MS);

      await expect(pending).resolves.toEqual({ projects: [], complete: false, degraded: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it('logs content errors without degrading', async () => {
    const error = new Error('bad .portfolio.md');

    const folio = await loadFolio(deps({ loadProjects: async () => ({ items: [published], errors: [error], sourceErrors: [] }) }));

    expect(folio).toMatchObject({ complete: true, degraded: false });
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });
});
