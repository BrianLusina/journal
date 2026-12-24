import { cloudinaryFromEnv, createIngest } from '@brianlusina/media/server';
import { isSanityConfigured } from '../sanity/client';
import { createGithubProjectSource, GITHUB_ORGANISATIONS, githubTokenFromEnv } from './github/source';
import { sanityProjectSource } from './sanity/source';
import type { ProjectAdapter, ProjectList, UnifiedProject } from './types';

/** Featured first; then those with an `order`, lowest first; then newest; then by title. */
export function sortProjects(projects: UnifiedProject[]): UnifiedProject[] {
  return [...projects].sort(
    (a, b) =>
      Number(b.featured) - Number(a.featured) ||
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      b.updatedAt.localeCompare(a.updatedAt) ||
      a.title.localeCompare(b.title),
  );
}

const asError = (reason: unknown) => (reason instanceof Error ? reason : new Error(String(reason)));

/** Rejects if `adapter` hasn't answered within `ms`, so one slow source can't hold up the others. */
function withinTime(adapter: ProjectAdapter, read: ReturnType<ProjectAdapter['getProjects']>, ms: number | undefined) {
  if (ms === undefined) return read;
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${adapter.source} projects timed out after ${ms} ms`)), ms);
  });
  return Promise.race([read, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Every source's projects, sorted. A slug taken by an earlier source wins; the later project is
 * reported and left out. A failing source, or one slower than `timeoutMs`, is reported; only when
 * every source fails does this reject.
 */
export async function loadProjects(
  adapters: ProjectAdapter[],
  { timeoutMs, ...options }: { preview?: boolean; timeoutMs?: number } = {},
): Promise<ProjectList> {
  const results = await Promise.allSettled(adapters.map(adapter => withinTime(adapter, adapter.getProjects(options), timeoutMs)));
  const failures = results.flatMap(r => (r.status === 'rejected' ? [asError(r.reason)] : []));
  if (adapters.length && failures.length === adapters.length) throw failures[0];

  const items: UnifiedProject[] = [];
  const errors: Error[] = [];
  const sourceErrors: Error[] = [];
  const seen = new Set<string>();
  for (const result of results) {
    if (result.status === 'rejected') {
      sourceErrors.push(asError(result.reason));
      continue;
    }
    errors.push(...result.value.errors);
    for (const project of result.value.items) {
      // Case-insensitively: a URL that differs only in case is the same page to a reader.
      const key = project.slug.toLowerCase();
      if (seen.has(key)) {
        errors.push(new Error(`Duplicate project slug "${project.slug}": ${project.id} left out`));
        continue;
      }
      seen.add(key);
      items.push(project);
    }
  }
  return { items: sortProjects(items), errors, sourceErrors };
}

/**
 * The GitHub sources, in priority order: the token owner's when GITHUB_PORTFOLIO_TOKEN is set, then
 * each of GITHUB_ORGANISATIONS whose GITHUB_PORTFOLIO_TOKEN_<ORGANISATION> is set, all ingesting
 * private images when Cloudinary is configured.
 */
export function githubProjectSourcesFromEnv(env: Record<string, string | undefined> = process.env): ProjectAdapter[] {
  const adapters: ProjectAdapter[] = [];
  const cloudinary = cloudinaryFromEnv(env);
  const images = cloudinary ? { cloudName: cloudinary.cloudName, ingest: createIngest(cloudinary) } : {};
  const token = githubTokenFromEnv(env);
  if (token) adapters.push(createGithubProjectSource({ token, ...images }));
  for (const organisation of GITHUB_ORGANISATIONS) {
    const orgToken = githubTokenFromEnv(env, organisation);
    if (orgToken) adapters.push(createGithubProjectSource({ token: orgToken, organisation, ...images }));
  }
  return adapters;
}

/**
 * The configured sources, in priority order: GitHub's (see githubProjectSourcesFromEnv), then Sanity
 * when configured (its client reads process.env).
 */
export function projectSourcesFromEnv(env: Record<string, string | undefined> = process.env): ProjectAdapter[] {
  const adapters = githubProjectSourcesFromEnv(env);
  if (isSanityConfigured()) adapters.push(sanityProjectSource);
  return adapters;
}
