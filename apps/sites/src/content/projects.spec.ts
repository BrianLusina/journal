import type { ProjectAdapter, ProjectSnapshot, UnifiedProject } from '@brianlusina/cms/projects';

const snapshot = vi.hoisted(() => ({ current: null as ProjectSnapshot }));
const liveGithub: ProjectAdapter = { source: 'github', getProjects: vi.fn(async () => ({ items: [], errors: [] })) };
const sanity: ProjectAdapter = { source: 'sanity', getProjects: vi.fn(async () => ({ items: [], errors: [] })) };

vi.mock('./githubSnapshot', () => ({
  get githubSnapshot() {
    return snapshot.current;
  },
}));
vi.mock('@brianlusina/cms/projects', async importOriginal => ({
  ...(await importOriginal<typeof import('@brianlusina/cms/projects')>()),
  projectSourcesFromEnv: vi.fn(() => [liveGithub, sanity]),
}));

const project = (slug: string, source: UnifiedProject['source']) =>
  ({ id: `${source}:${slug}`, source, slug, title: slug, featured: false, updatedAt: '2026-01-01' }) as UnifiedProject;

describe('loadSiteProjects', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    snapshot.current = { items: [project('koin', 'github')], errors: [] };
  });

  it("lists GitHub's projects from the build's snapshot and never calls GitHub", async () => {
    vi.mocked(sanity.getProjects).mockResolvedValueOnce({ items: [project('studio', 'sanity')], errors: [] });
    const { loadSiteProjects } = await import('./projects');
    const list = await loadSiteProjects();
    expect(list.items.map(p => p.slug).sort()).toEqual(['koin', 'studio']);
    expect(list.sourceErrors).toEqual([]);
    expect(liveGithub.getProjects).not.toHaveBeenCalled();
  });

  it('reads Sanity on every request', async () => {
    const { loadSiteProjects } = await import('./projects');
    await loadSiteProjects();
    await loadSiteProjects();
    expect(sanity.getProjects).toHaveBeenCalledTimes(2);
  });

  it('lists only Sanity when there is no snapshot', async () => {
    snapshot.current = null;
    vi.mocked(sanity.getProjects).mockResolvedValueOnce({ items: [project('studio', 'sanity')], errors: [] });
    const { loadSiteProjects } = await import('./projects');
    expect((await loadSiteProjects()).items.map(p => p.slug)).toEqual(['studio']);
  });

  it('gives each source SOURCE_TIMEOUT_MS, inside the page budget', async () => {
    const { SOURCE_TIMEOUT_MS } = await import('./projects');
    const { CONTENT_TIMEOUT_MS } = await import('./timeout');
    expect(SOURCE_TIMEOUT_MS).toBeLessThan(CONTENT_TIMEOUT_MS);
  });

  it("lists GitHub's projects when Sanity is slower than SOURCE_TIMEOUT_MS", async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(sanity.getProjects).mockImplementationOnce(() => new Promise(() => {}));
      const { loadSiteProjects, SOURCE_TIMEOUT_MS } = await import('./projects');
      const list = loadSiteProjects();
      await vi.advanceTimersByTimeAsync(SOURCE_TIMEOUT_MS);
      const result = await list;
      expect(result.items.map(p => p.slug)).toEqual(['koin']);
      expect(result.sourceErrors).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
