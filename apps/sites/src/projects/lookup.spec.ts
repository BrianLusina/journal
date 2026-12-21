import type { UnifiedProject } from '@brianlusina/cms/projects';
import type { FolioContent } from '../content/folio';
import { lookupProject } from './lookup';

const project = (slug: string) => ({ slug, title: slug }) as UnifiedProject;
const content = (over: Partial<FolioContent> = {}): FolioContent => ({
  projects: [project('journal')],
  complete: true,
  degraded: false,
  ...over,
});

describe('lookupProject', () => {
  it('finds by exact slug', () => {
    expect(lookupProject(content(), 'journal')).toEqual({ kind: 'found', project: project('journal') });
  });

  it('redirects a slug in another case to the canonical one', () => {
    expect(lookupProject(content(), 'Journal')).toEqual({ kind: 'redirect', location: '/projects/journal' });
  });

  it('encodes the slug in the redirect location', () => {
    expect(lookupProject(content({ projects: [project('my app')] }), 'My App')).toEqual({
      kind: 'redirect',
      location: '/projects/my%20app',
    });
  });

  it('is not-found when complete and absent', () => {
    expect(lookupProject(content(), 'nope')).toEqual({ kind: 'not-found' });
  });

  it('is unavailable when incomplete and absent', () => {
    expect(lookupProject(content({ complete: false, degraded: true }), 'nope')).toEqual({ kind: 'unavailable' });
  });

  it('finds a present project even when incomplete', () => {
    expect(lookupProject(content({ complete: false, degraded: true }), 'journal')).toEqual({
      kind: 'found',
      project: project('journal'),
    });
  });
});
