import { normaliseRepoPath, updatedAt } from './map';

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
