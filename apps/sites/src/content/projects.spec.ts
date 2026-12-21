import type { ProjectAdapter } from '@brianlusina/cms/projects';

const github: ProjectAdapter = { source: 'github', getProjects: vi.fn(async () => ({ items: [], errors: [] })) };
const sanity: ProjectAdapter = { source: 'sanity', getProjects: vi.fn(async () => ({ items: [], errors: [] })) };

vi.mock('@brianlusina/cms/projects', async importOriginal => ({
  ...(await importOriginal<typeof import('@brianlusina/cms/projects')>()),
  projectSourcesFromEnv: vi.fn(() => [github, sanity]),
}));

describe('loadSiteProjects', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  it('keeps GitHub in memory between requests, but reads Sanity every time', async () => {
    const { loadSiteProjects } = await import('./projects');
    await loadSiteProjects();
    await loadSiteProjects();
    expect(github.getProjects).toHaveBeenCalledTimes(1);
    expect(sanity.getProjects).toHaveBeenCalledTimes(2);
  });

  it('gives each source SOURCE_TIMEOUT_MS, inside the page budget', async () => {
    const { SOURCE_TIMEOUT_MS } = await import('./projects');
    const { CONTENT_TIMEOUT_MS } = await import('./timeout');
    expect(SOURCE_TIMEOUT_MS).toBeLessThan(CONTENT_TIMEOUT_MS);
  });

  it('lists Sanity projects when GitHub is slower than SOURCE_TIMEOUT_MS', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(github.getProjects).mockImplementationOnce(() => new Promise(() => {}));
      vi.mocked(sanity.getProjects).mockResolvedValueOnce({ items: [{ slug: 'koin' } as never], errors: [] });
      const { loadSiteProjects, SOURCE_TIMEOUT_MS } = await import('./projects');
      const list = loadSiteProjects();
      await vi.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS);
      const result = await list;
      expect(result.items).toEqual([{ slug: 'koin' }]);
      expect(result.sourceErrors).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
