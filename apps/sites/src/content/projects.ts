import { waitUntil } from '@vercel/functions';
import {
  cachedProjectSource,
  loadProjects,
  projectSourcesFromEnv,
  type ProjectAdapter,
  type ProjectList,
} from '@brianlusina/cms/projects';

/** Each project source's share of the page budget (CONTENT_TIMEOUT_MS); a slower source is reported, not awaited. */
export const SOURCE_TIMEOUT_MS = 1500;
/** How long this server instance keeps GitHub's projects. The CDN re-renders within 300 s, so staleness stays bounded. */
export const GITHUB_CACHE_MS = 60_000;

let sources: ProjectAdapter[] | undefined;

/**
 * The live projects, for home and folio. GitHub's listing is slow, so it is kept in memory and a load
 * that outlives the page's wait finishes in the background (waitUntil) to serve the next request.
 * Sanity is read every time, so a publish shows on the next render.
 */
export function loadSiteProjects(): Promise<ProjectList> {
  sources ??= projectSourcesFromEnv().map(source =>
    source.source === 'github' ? cachedProjectSource(source, { ttlMs: GITHUB_CACHE_MS, keepAlive: waitUntil }) : source,
  );
  return loadProjects(sources, { timeoutMs: SOURCE_TIMEOUT_MS });
}
