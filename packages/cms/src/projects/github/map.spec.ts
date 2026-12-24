import { toProject } from './map';
import { normaliseRepoPath, projectId, updatedAt } from './map';
import type { ListedRepo } from './query';

describe('updatedAt', () => {
  it('is the later of lastReviewed and the last push', () => {
    expect(updatedAt('2026-10-01', '2026-11-20T10:00:00Z')).toBe('2026-11-20T10:00:00.000Z');
    expect(updatedAt('2026-12-01', '2026-11-20T10:00:00Z')).toBe('2026-12-01T00:00:00.000Z');
  });
  it('is lastReviewed when the repo was never pushed', () =>
    expect(updatedAt('2026-10-01', null)).toBe('2026-10-01T00:00:00.000Z'));
});

describe('normaliseRepoPath', () => {
  it('normalises relative paths and refuses ones that leave the repo', () => {
    expect(normaliseRepoPath('./a/../b.md')).toBe('b.md');
    expect(normaliseRepoPath('../x.md')).toBeNull();
  });
  it('reads a leading slash as the repo root, and decodes escapes', () => {
    expect(normaliseRepoPath('/docs/a%20b.png')).toBe('docs/a b.png');
  });
});

describe('toProject in a private repo', () => {
  const repo = { name: 'secret', owner: { login: 'BrianLusina' }, isPrivate: true, pushedAt: null } as ListedRepo;
  const file = {
    frontmatter: { title: 'S', tagline: 't', summary: 's', kind: 'work', status: 'live', stack: ['Go'], year: 2024, lastReviewed: '2026-01-01' },
    body: '[a](https://github.com./BrianLusina/secret) ![i](https://raw.githubusercontent.com./BrianLusina/secret/main/x.png) <a href="https://GITHUB.COM./x">b</a>',
  } as const;
  it('refuses GitHub hosts written with a trailing dot', () => {
    const { bodyHtml } = toProject(repo, 'c0', file as never, { ingested: new Map() });
    expect(bodyHtml).not.toMatch(/github/i);
  });

  it('drops frontmatter links to GitHub, keeping the others', () => {
    const links = { live: 'https://app.example.com', docs: 'https://github.com/BrianLusina/secret/wiki' };
    const project = toProject(repo, 'c0', { ...file, frontmatter: { ...file.frontmatter, links } } as never, {
      ingested: new Map(),
    });
    expect(project.links).toEqual({ live: 'https://app.example.com' });
  });
});

describe('projectId', () => {
  it("keeps github:<repo> for the token owner's repos", () =>
    expect(projectId({ name: 'kvault', owner: { login: 'BrianLusina' } })).toBe('github:kvault'));
  it("is github:<owner>/<repo> for an organisation's", () =>
    expect(projectId({ name: 'kvz', owner: { login: 'SanctumLabs' } })).toBe('github:SanctumLabs/kvz'));
});

describe("toProject in an organisation's public repo", () => {
  const repo = {
    name: 'kvz',
    url: 'https://github.com/SanctumLabs/kvz',
    owner: { login: 'SanctumLabs' },
    isPrivate: false,
    isArchived: false,
    stargazerCount: 3,
    pushedAt: null,
  } as ListedRepo;
  const file = {
    frontmatter: { title: 'K', tagline: 't', summary: 's', kind: 'oss', status: 'live', stack: ['Go'], year: 2024, lastReviewed: '2026-01-01', cover: 'docs/c.png' },
    body: '[setup](docs/setup.md)',
  } as const;

  it("links and serves images from the organisation's repo", () => {
    const project = toProject(repo, 'c0', file as never, { ingested: new Map() });
    expect(project.id).toBe('github:SanctumLabs/kvz');
    expect(project.slug).toBe('kvz');
    expect(project.links.repo).toBe('https://github.com/SanctumLabs/kvz');
    expect(project.bodyHtml).toContain('href="https://github.com/SanctumLabs/kvz/blob/c0/docs/setup.md"');
    expect(project.cover?.locator).toEqual({ kind: 'remote', url: 'https://raw.githubusercontent.com/SanctumLabs/kvz/c0/docs/c.png' });
  });
});
