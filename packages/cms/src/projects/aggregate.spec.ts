import { createGithubProjectSource } from './github/source';
import { githubProjectSourcesFromEnv, loadProjects, projectSourcesFromEnv, sortProjects } from './aggregate';
import type { ProjectAdapter, ProjectSource, UnifiedProject } from './types';

vi.mock('./github/source', async importOriginal => {
  const actual = await importOriginal<typeof import('./github/source')>();
  return { ...actual, createGithubProjectSource: vi.fn(actual.createGithubProjectSource) };
});

function project(fields: Partial<UnifiedProject> & { title: string }): UnifiedProject {
  const source = fields.source ?? 'github';
  const slug = fields.slug ?? fields.title.toLowerCase();
  return {
    id: `${source}:${fields.title}`,
    source,
    slug,
    tagline: '',
    summary: '',
    kind: 'oss',
    status: 'live',
    stack: ['Go'],
    year: 2024,
    lastReviewed: '2026-01-01',
    updatedAt: '2026-01-01T00:00:00.000Z',
    featured: false,
    draft: false,
    links: {},
    bodyHtml: '',
    ...fields,
  };
}

const adapter = (source: ProjectSource, items: UnifiedProject[], errors: Error[] = []): ProjectAdapter => ({
  source,
  getProjects: vi.fn(async () => ({ items, errors })),
});
const failing = (source: ProjectSource, message: string): ProjectAdapter => ({
  source,
  getProjects: vi.fn(async () => Promise.reject(new Error(message))),
});

describe('sortProjects', () => {
  it('puts featured first, then by order, then newest, then by title', () => {
    const projects = [
      project({ title: 'Old' }),
      project({ title: 'Ordered second', order: 2 }),
      project({ title: 'Beta', updatedAt: '2026-06-01T00:00:00.000Z' }),
      project({ title: 'Featured', featured: true }),
      project({ title: 'Alpha', updatedAt: '2026-06-01T00:00:00.000Z' }),
      project({ title: 'Ordered first', order: 1 }),
    ];
    expect(sortProjects(projects).map(p => p.title)).toEqual([
      'Featured',
      'Ordered first',
      'Ordered second',
      'Alpha',
      'Beta',
      'Old',
    ]);
  });

  it('leaves its input alone', () => {
    const projects = [project({ title: 'B' }), project({ title: 'A' })];
    sortProjects(projects);
    expect(projects.map(p => p.title)).toEqual(['B', 'A']);
  });
});

describe('loadProjects', () => {
  it('keeps the first project for a slug and reports the other', async () => {
    const github = adapter('github', [project({ title: 'Foo', slug: 'foo' })]);
    const sanity = adapter('sanity', [project({ title: 'foo', source: 'sanity', slug: 'foo' })]);
    const { items, errors } = await loadProjects([github, sanity]);
    expect(items.map(p => p.id)).toEqual(['github:Foo']);
    expect(errors.map(e => e.message)).toEqual(['Duplicate project slug "foo": sanity:foo left out']);
  });

  it('treats slugs that differ only in case as a clash', async () => {
    const github = adapter('github', [project({ title: 'Foo', slug: 'foo' })]);
    const sanity = adapter('sanity', [project({ title: 'Foo', source: 'sanity', slug: 'Foo' })]);
    const { items, errors } = await loadProjects([github, sanity]);
    expect(items.map(p => p.id)).toEqual(['github:Foo']);
    expect(errors.map(e => e.message)).toEqual(['Duplicate project slug "Foo": sanity:Foo left out']);
  });

  it("merges every source's projects and errors, and passes preview on", async () => {
    const github = adapter('github', [project({ title: 'A' })], [new Error('a: broken')]);
    const sanity = adapter('sanity', [project({ title: 'B', source: 'sanity' })]);
    const { items, errors } = await loadProjects([github, sanity], { preview: true });
    expect(items.map(p => p.title)).toEqual(['A', 'B']);
    expect(errors.map(e => e.message)).toEqual(['a: broken']);
    expect(github.getProjects).toHaveBeenCalledWith({ preview: true });
  });

  it('reports a rejected source in sourceErrors, not errors', async () => {
    const { items, errors, sourceErrors } = await loadProjects([
      failing('github', 'rate limited'),
      adapter('sanity', [project({ title: 'B' })]),
    ]);
    expect(items.map(p => p.title)).toEqual(['B']);
    expect(sourceErrors.map(e => e.message)).toEqual(['rate limited']);
    expect(errors).toEqual([]);
  });

  it('rejects when every source fails', async () =>
    expect(loadProjects([failing('github', 'first'), failing('sanity', 'second')])).rejects.toThrow('first'));

  it('reports a source that runs past timeoutMs, and keeps the others', async () => {
    vi.useFakeTimers();
    try {
      const slow: ProjectAdapter = { source: 'github', getProjects: vi.fn(() => new Promise<never>(() => {})) };
      const list = loadProjects([slow, adapter('sanity', [project({ title: 'Koin', source: 'sanity' })])], { timeoutMs: 1500 });
      await vi.advanceTimersByTimeAsync(1500);
      const result = await list;
      expect(result.items.map(p => p.title)).toEqual(['Koin']);
      expect(result.sourceErrors.map(e => e.message)).toEqual(['github projects timed out after 1500 ms']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for a source without timeoutMs', async () => {
    vi.useFakeTimers();
    try {
      const late: ProjectAdapter = {
        source: 'github',
        getProjects: () => new Promise(resolve => setTimeout(() => resolve({ items: [project({ title: 'Late' })], errors: [] }), 60_000)),
      };
      const list = loadProjects([late]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect((await list).items.map(p => p.title)).toEqual(['Late']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lists nothing without sources', async () => expect(loadProjects([])).resolves.toEqual({ items: [], errors: [], sourceErrors: [] }));
});

describe('projectSourcesFromEnv', () => {
  const CLOUDINARY = { CLOUDINARY_CLOUD_NAME: 'demo', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's' };
  const SANITY = { SANITY_PROJECT_ID: 'proj', SANITY_API_TOKEN: 't' };
  const sources = (env: Record<string, string>) => {
    for (const [name, value] of Object.entries({ SANITY_PROJECT_ID: '', SANITY_API_TOKEN: '', ...env })) vi.stubEnv(name, value);
    return projectSourcesFromEnv(env).map(a => a.source);
  };
  afterEach(() => vi.unstubAllEnvs());

  it('builds GitHub with ingest, then each organisation on GitHub, then Sanity, from the environment', () => {
    vi.mocked(createGithubProjectSource).mockClear();
    const env = { GITHUB_PORTFOLIO_TOKEN: 'gh', GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: 'org', ...CLOUDINARY, ...SANITY };
    expect(sources(env)).toEqual(['github', 'github', 'sanity']);
    expect(createGithubProjectSource).toHaveBeenNthCalledWith(1, { token: 'gh', cloudName: 'demo', ingest: expect.any(Function) });
    expect(createGithubProjectSource).toHaveBeenNthCalledWith(2, {
      token: 'org',
      organisation: 'SanctumLabs',
      cloudName: 'demo',
      ingest: expect.any(Function),
    });

    vi.mocked(createGithubProjectSource).mockClear();
    expect(sources({ GITHUB_PORTFOLIO_TOKEN: 'gh' })).toEqual(['github']);
    expect(createGithubProjectSource).toHaveBeenLastCalledWith({ token: 'gh' });

    expect(sources({ ...CLOUDINARY, ...SANITY })).toEqual(['sanity']);
    expect(sources({})).toEqual([]);
  });

  it("builds an organisation's source only with its own token", () => {
    vi.mocked(createGithubProjectSource).mockClear();
    expect(sources({ GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: 'org' })).toEqual(['github']);
    expect(createGithubProjectSource).toHaveBeenLastCalledWith({ token: 'org', organisation: 'SanctumLabs' });
  });
});

describe('githubProjectSourcesFromEnv', () => {
  it("is the owner's source, then each organisation's with a token, and empty without tokens", () => {
    expect(githubProjectSourcesFromEnv({ GITHUB_PORTFOLIO_TOKEN: 'gh', GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: 'org' })).toHaveLength(2);
    expect(createGithubProjectSource).toHaveBeenLastCalledWith({ token: 'org', organisation: 'SanctumLabs' });
    expect(githubProjectSourcesFromEnv({})).toEqual([]);
  });
});
