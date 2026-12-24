import { RetryableProjectError } from './github/source';
import { snapshotProjectSource, takeProjectSnapshot } from './snapshot';
import type { ProjectAdapter, UnifiedProject } from './types';

const project = { id: 'github:koin', slug: 'koin', title: 'Koin' } as UnifiedProject;
const github = (getProjects: ProjectAdapter['getProjects']): ProjectAdapter => ({ source: 'github', getProjects });

describe('takeProjectSnapshot', () => {
  it('is null when the source is not configured', async () => {
    expect(await takeProjectSnapshot(undefined)).toBeNull();
  });

  it('keeps the published projects and the content problems, as messages', async () => {
    const getProjects = vi.fn(async () => ({ items: [project], errors: [new Error('old-repo: .portfolio.md not found')] }));
    expect(await takeProjectSnapshot(github(getProjects))).toEqual({
      items: [project],
      errors: ['old-repo: .portfolio.md not found'],
    });
    expect(getProjects).toHaveBeenCalledWith();
  });

  it('survives a JSON round trip, as the build writes it', async () => {
    const snapshot = await takeProjectSnapshot(github(async () => ({ items: [project], errors: [] })));
    expect(JSON.parse(JSON.stringify(snapshot))).toEqual(snapshot);
  });

  it('rejects when the source fails', async () => {
    await expect(takeProjectSnapshot(github(async () => Promise.reject(new Error('GitHub: 502'))))).rejects.toThrow(
      'GitHub: 502',
    );
  });

  it('rejects when an image failed in a way a retry could fix', async () => {
    const errors = [new RetryableProjectError('private-app: image docs/arch.png not ingested: Cloudinary upload failed: 500')];
    await expect(takeProjectSnapshot(github(async () => ({ items: [project], errors })))).rejects.toThrow(
      'github projects: private-app: image docs/arch.png not ingested: Cloudinary upload failed: 500',
    );
  });
});

describe('snapshotProjectSource', () => {
  it('serves the snapshot as the github source', async () => {
    const source = snapshotProjectSource({ items: [project], errors: ['old-repo: .portfolio.md not found'] });
    expect(source.source).toBe('github');
    const { items, errors } = await source.getProjects();
    expect(items).toEqual([project]);
    expect(errors.map(error => error.message)).toEqual(['old-repo: .portfolio.md not found']);
  });
});
