import { RetryableProjectError } from './github/source';
import type { ProjectAdapter, UnifiedProject } from './types';

/**
 * GitHub's published projects, taken when the sites are built, so no page waits on GitHub (#1048).
 * `errors` are the content problems the load reported; null means the source isn't configured.
 */
export type ProjectSnapshot = { items: UnifiedProject[]; errors: string[] } | null;

/**
 * Loads `adapter`'s published projects for a snapshot. Rejects when the source fails, or when an
 * image failed in a way a retry could fix: the build then fails and the last good deployment keeps
 * serving, rather than one that lacks the project or the image until the next build.
 */
export async function takeProjectSnapshot(adapter: ProjectAdapter | undefined): Promise<ProjectSnapshot> {
  if (!adapter) return null;
  const { items, errors } = await adapter.getProjects();
  const retryable = errors.filter(error => error instanceof RetryableProjectError);
  if (retryable.length) {
    throw new Error(`${adapter.source} projects: ${retryable.map(error => error.message).join('; ')}`);
  }
  return { items, errors: errors.map(error => error.message) };
}

/** A snapshot as the GitHub project source, read like any other. */
export function snapshotProjectSource(snapshot: NonNullable<ProjectSnapshot>): ProjectAdapter {
  return {
    source: 'github',
    getProjects: async () => ({ items: snapshot.items, errors: snapshot.errors.map(message => new Error(message)) }),
  };
}
