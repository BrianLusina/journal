import type { UnifiedProject } from '@brianlusina/cms/projects';
import type { FolioContent } from '../content/folio';

export type Lookup =
  | { kind: 'found'; project: UnifiedProject }
  | { kind: 'redirect'; location: string } // same project, canonical (lower-case) slug
  | { kind: 'not-found' }
  | { kind: 'unavailable' }; // not found, but a source failed

/** Finds a project by slug; a slug in another case redirects to the canonical one. */
export function lookupProject(content: FolioContent, slug: string): Lookup {
  const exact = content.projects.find(project => project.slug === slug);
  if (exact) return { kind: 'found', project: exact };
  const lower = slug.toLowerCase();
  const other = content.projects.find(project => project.slug.toLowerCase() === lower);
  if (other) return { kind: 'redirect', location: `/projects/${encodeURIComponent(other.slug)}` };
  return content.complete ? { kind: 'not-found' } : { kind: 'unavailable' };
}
