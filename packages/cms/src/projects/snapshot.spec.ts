import { RetryableProjectError } from './github/source';
import { snapshotProjectSource, takeProjectSnapshot } from './snapshot';
import type { ProjectAdapter, UnifiedProject } from './types';

const project = (slug: string, owner = 'BrianLusina') =>
  ({ id: `github:${owner}/${slug}`, source: 'github', slug, title: slug, featured: false, updatedAt: '2026-01-01' }) as UnifiedProject;
const github = (getProjects: ProjectAdapter['getProjects']): ProjectAdapter => ({ source: 'github', getProjects });

describe('takeProjectSnapshot', () => {
  it('is null when no GitHub source is configured', async () => {
    expect(await takeProjectSnapshot([])).toBeNull();
  });

  it('keeps the published projects and the content problems, as messages', async () => {
    const getProjects = vi.fn(async () => ({ items: [project('koin')], errors: [new Error('old-repo: .portfolio.md not found')] }));
    expect(await takeProjectSnapshot([github(getProjects)])).toEqual({
      items: [project('koin')],
      errors: ['old-repo: .portfolio.md not found'],
    });
    expect(getProjects).toHaveBeenCalledWith({});
  });

  it("merges every owner's projects; an earlier owner keeps a duplicate slug", async () => {
    const snapshot = await takeProjectSnapshot([
      github(async () => ({ items: [project('koin')], errors: [] })),
      github(async () => ({ items: [project('koin', 'sanctumlabs'), project('vault', 'sanctumlabs')], errors: [] })),
    ]);
    expect(snapshot?.items.map(p => p.id).sort()).toEqual(['github:BrianLusina/koin', 'github:sanctumlabs/vault']);
    expect(snapshot?.errors).toEqual(['Duplicate project slug "koin": github:sanctumlabs/koin left out']);
  });

  it('survives a JSON round trip, as the build writes it', async () => {
    const snapshot = await takeProjectSnapshot([github(async () => ({ items: [project('koin')], errors: [] }))]);
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('rejects when any source fails, even if another loaded', async () => {
    const snapshot = takeProjectSnapshot([
      github(async () => ({ items: [project('koin')], errors: [] })),
      github(async () => Promise.reject(new Error('GitHub owner sanctumlabs not found'))),
    ]);
    await expect(snapshot).rejects.toThrow('GitHub projects: GitHub owner sanctumlabs not found');
  });

  it('rejects when an image failed in a way a retry could fix', async () => {
    const errors = [new RetryableProjectError('private-app: image docs/arch.png not ingested: Cloudinary upload failed: 500')];
    await expect(takeProjectSnapshot([github(async () => ({ items: [project('koin')], errors }))])).rejects.toThrow(
      'GitHub projects: private-app: image docs/arch.png not ingested: Cloudinary upload failed: 500',
    );
  });
});

describe('snapshotProjectSource', () => {
  it('serves the snapshot as the github source', async () => {
    const source = snapshotProjectSource({ items: [project('koin')], errors: ['old-repo: .portfolio.md not found'] });
    expect(source.source).toBe('github');
    const { items, errors } = await source.getProjects();
    expect(items).toEqual([project('koin')]);
    expect(errors.map(error => error.message)).toEqual(['old-repo: .portfolio.md not found']);
  });
});
