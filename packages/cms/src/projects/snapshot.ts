import { loadProjects } from './aggregate';
import { RetryableProjectError } from './github/source';
import type { ProjectAdapter, UnifiedProject } from './types';

/**
 * GitHub's published projects, taken when the sites are built, so no page waits on GitHub (#1048).
 * `errors` are the content problems the load reported; null means no GitHub source is configured.
 */
export type ProjectSnapshot = { items: UnifiedProject[]; errors: string[] } | null;

/**
 * Loads the published projects of every source in `adapters` (in priority order: an earlier source
 * keeps a duplicate slug) for a snapshot. Rejects when any source fails, or when an image failed in
 * a way a retry could fix: the build then fails and the last good deployment keeps serving, rather
 * than one that lacks those projects or the image until the next build.
 */
export async function takeProjectSnapshot(adapters: ProjectAdapter[]): Promise<ProjectSnapshot> {
  if (!adapters.length) return null;
  const { items, errors, sourceErrors } = await loadProjects(adapters);
  const failures = [...sourceErrors, ...errors.filter(error => error instanceof RetryableProjectError)];
  if (failures.length) throw new Error(`GitHub projects: ${failures.map(error => error.message).join('; ')}`);
  return { items, errors: errors.map(error => error.message) };
}

/** A snapshot as the GitHub project source, read like any other. */
export function snapshotProjectSource(snapshot: NonNullable<ProjectSnapshot>): ProjectAdapter {
  return {
    source: 'github',
    getProjects: async () => ({ items: snapshot.items, errors: snapshot.errors.map(message => new Error(message)) }),
  };
}
