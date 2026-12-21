import { selectFeatured } from '../featured';
import type { UnifiedProject } from './types';

const newestFirst = (a: UnifiedProject, b: UnifiedProject) =>
  b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title);

/**
 * `count` projects: the featured ones, newest first, filled with the newest. Drafts are left out
 * and `order` is ignored.
 */
export function featuredProjects(projects: readonly UnifiedProject[], count: number): UnifiedProject[] {
  const live = projects.filter(project => !project.draft).sort(newestFirst);
  return selectFeatured(
    live.filter(project => project.featured),
    live,
    count,
    project => project.id,
  );
}
