import { SITE_DEFAULTS, type ExperienceEntry, type Profile, type SiteSettings } from '@brianlusina/cms/site';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import type { UnifiedPost } from '@brianlusina/cms';
import { CONTENT_TIMEOUT_MS } from './timeout';
import { DEFAULT_NAME, loadHome, type HomeDeps } from './home';

const profile = {
  name: 'Brian L',
  headline: 'Profile headline',
  shortBio: 'Profile bio',
  workingWith: ['Rust'],
  socialLinks: [],
} as unknown as Profile;
const settings: SiteSettings = { ...SITE_DEFAULTS, hero: {}, nav: [] };
const experience = [{ id: 'e1' }] as ExperienceEntry[];
const projects = [{ id: 'pr1', slug: 'pr1' }] as UnifiedProject[];
const posts = [
  { id: 'a', slug: 'a', title: 'A', category: 'Eng', publishDate: '2026-01-01', thumbnail: { url: 'u' } },
  { id: 'b', slug: 'b', title: 'B', publishDate: '2026-01-02' },
] as UnifiedPost[];

const deps = (over: Partial<HomeDeps> = {}): HomeDeps => ({
  getProfile: async () => profile,
  getExperience: async () => experience,
  getSiteSettings: async () => settings,
  loadProjects: async () => ({ items: projects, errors: [], sourceErrors: [] }),
  loadFeaturedPosts: async () => ({ items: posts, errors: [] }),
  thumbnail: async post => (post.thumbnail ? 'thumb' : undefined),
  ...over,
});

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('loadHome', () => {
  it('builds every section from its source', async () => {
    const home = await loadHome(deps());

    expect(home).toEqual({
      name: 'Brian L',
      hero: { headline: 'Profile headline', intro: 'Profile bio', workingWith: ['Rust'] },
      experience,
      projects,
      posts: [
        { id: 'a', slug: 'a', title: 'A', category: 'Eng', publishDate: '2026-01-01', thumbnail: 'thumb' },
        { id: 'b', slug: 'b', title: 'B', category: '', publishDate: '2026-01-02' },
      ],
      degraded: false,
    });
  });

  it('prefers the hero from Site settings', async () => {
    const home = await loadHome(deps({ getSiteSettings: async () => ({ ...settings, hero: { headline: 'H', intro: 'I' } }) }));

    expect(home.hero).toEqual({ headline: 'H', intro: 'I', workingWith: ['Rust'] });
  });

  it('uses the counts from Site settings', async () => {
    const loadFeaturedPosts = vi.fn(async () => ({ items: posts, errors: [] }));
    const many = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, slug: `p${i}`, updatedAt: `2026-01-0${i + 1}`, draft: false })) as UnifiedProject[];

    const home = await loadHome(
      deps({
        getSiteSettings: async () => ({ ...settings, featuredPosts: 3, featuredProjects: 2 }),
        loadFeaturedPosts,
        loadProjects: async () => ({ items: many, errors: [], sourceErrors: [] }),
      }),
    );

    expect(loadFeaturedPosts).toHaveBeenCalledWith(3);
    expect(home.projects.map(p => p.id)).toEqual(['p3', 'p2']);
  });

  it("never features a project whose slug is an old folio path, and lets the next one take its place", async () => {
    const items = [
      { id: 'reserved', slug: 'OSS', featured: true, updatedAt: '2026-01-03', draft: false },
      { id: 'koin', slug: 'koin', featured: false, updatedAt: '2026-01-02', draft: false },
    ] as UnifiedProject[];

    const home = await loadHome(
      deps({
        getSiteSettings: async () => ({ ...settings, featuredProjects: 1 }),
        loadProjects: async () => ({ items, errors: [], sourceErrors: [] }),
      }),
    );

    expect(home.projects.map(p => p.id)).toEqual(['koin']);
  });

  it('shows the default name and is degraded without a profile', async () => {
    const home = await loadHome(deps({ getProfile: async () => null }));

    expect(home.name).toBe(DEFAULT_NAME);
    expect(home.hero).toEqual({ workingWith: [] });
    expect(home.degraded).toBe(true);
  });

  it.each([
    ['getProfile', 'profile'],
    ['getExperience', 'experience'],
    ['loadProjects', 'projects'],
    ['loadFeaturedPosts', 'posts'],
  ] as const)('hides a section and is degraded when %s rejects', async (key, section) => {
    const home = await loadHome(deps({ [key]: async () => Promise.reject(new Error('down')) }));

    expect(home.degraded).toBe(true);
    if (section === 'profile') expect(home.name).toBe(DEFAULT_NAME);
    else expect(home[section]).toEqual([]);
  });

  it('falls back to defaults and is degraded when Site settings reject', async () => {
    const loadFeaturedPosts = vi.fn(async () => ({ items: posts, errors: [] }));

    const home = await loadHome(deps({ getSiteSettings: async () => Promise.reject(new Error('down')), loadFeaturedPosts }));

    expect(loadFeaturedPosts).toHaveBeenCalledWith(SITE_DEFAULTS.featuredPosts);
    expect(home.degraded).toBe(true);
  });

  it('is degraded when posts report source errors', async () => {
    const home = await loadHome(deps({ loadFeaturedPosts: async () => ({ items: posts, errors: [new Error('notion')] }) }));

    expect(home.posts).toHaveLength(2);
    expect(home.degraded).toBe(true);
  });

  it('logs project content errors without degrading', async () => {
    const error = new Error('bad .portfolio.md');

    const home = await loadHome(deps({ loadProjects: async () => ({ items: projects, errors: [error], sourceErrors: [] }) }));

    expect(home.degraded).toBe(false);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('is degraded when a project source fails while another succeeds', async () => {
    const error = new Error('github down');

    const home = await loadHome(deps({ loadProjects: async () => ({ items: projects, errors: [], sourceErrors: [error] }) }));

    expect(home.projects).toEqual(projects);
    expect(home.degraded).toBe(true);
    expect(console.error).toHaveBeenCalledWith(expect.any(String), error);
  });

  it('logs when Sanity gives no Profile', async () => {
    await loadHome(deps({ getProfile: async () => null }));

    expect(console.error).toHaveBeenCalledWith('Home: no Profile document');
  });

  it('hides a section and is degraded when its read exceeds the budget', async () => {
    vi.useFakeTimers();
    try {
      const never = () => new Promise<never>(() => {});
      const pending = loadHome(deps({ getExperience: never }));
      await vi.advanceTimersByTimeAsync(CONTENT_TIMEOUT_MS);
      const home = await pending;

      expect(home.experience).toEqual([]);
      expect(home.degraded).toBe(true);
      expect(console.error).toHaveBeenCalledWith('Home: Experience read failed', expect.objectContaining({ message: expect.stringContaining('timed out') }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops a thumbnail that fails to resolve and is degraded, never rejecting', async () => {
    const home = await loadHome(deps({ thumbnail: async () => Promise.reject(new Error('x')) }));

    expect(home.posts.map(p => p.thumbnail)).toEqual([undefined, undefined]);
    expect(home.degraded).toBe(true);
  });

  it('is not degraded by a post that has no thumbnail', async () => {
    const home = await loadHome(deps({ thumbnail: async () => undefined }));

    expect(home.posts.map(p => p.thumbnail)).toEqual([undefined, undefined]);
    expect(home.degraded).toBe(false);
  });

  it('drops a thumbnail and is degraded when it exceeds the budget', async () => {
    vi.useFakeTimers();
    try {
      const pending = loadHome(deps({ thumbnail: () => new Promise<never>(() => {}) }));
      await vi.advanceTimersByTimeAsync(CONTENT_TIMEOUT_MS);
      const home = await pending;

      expect(home.posts.map(p => p.thumbnail)).toEqual([undefined, undefined]);
      expect(home.degraded).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('aborts a thumbnail that exceeds the budget', async () => {
    vi.useFakeTimers();
    try {
      const signals: AbortSignal[] = [];
      const pending = loadHome(
        deps({
          thumbnail: (_post, signal) => {
            signals.push(signal!);
            return new Promise<never>(() => {});
          },
        }),
      );
      await vi.advanceTimersByTimeAsync(CONTENT_TIMEOUT_MS);
      const home = await pending;

      expect(signals).toHaveLength(2);
      expect(signals.every(signal => signal.aborted)).toBe(true);
      expect(home.posts.map(p => p.thumbnail)).toEqual([undefined, undefined]);
      expect(home.degraded).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('never rejects', async () => {
    const down = async () => Promise.reject(new Error('down'));

    await expect(
      loadHome(deps({ getProfile: down, getExperience: down, getSiteSettings: down, loadProjects: down, loadFeaturedPosts: down })),
    ).resolves.toMatchObject({ degraded: true, posts: [], projects: [], experience: [] });
  });
});
