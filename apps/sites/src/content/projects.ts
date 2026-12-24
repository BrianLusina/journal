import {
  loadProjects,
  projectSourcesFromEnv,
  snapshotProjectSource,
  type ProjectAdapter,
  type ProjectList,
} from '@brianlusina/cms/projects';
import { githubSnapshot } from './githubSnapshot';

/** Each project source's share of the page budget (CONTENT_TIMEOUT_MS); a slower source is reported, not awaited. */
export const SOURCE_TIMEOUT_MS = 1500;

let sources: ProjectAdapter[] | undefined;

/**
 * The live projects, for home and folio. GitHub's come from the snapshot taken at build time, so no
 * page waits on GitHub (#1048); a repo change reaches them through a rebuild (see "Freshness" in
 * docs/ARCHITECTURE.md). Sanity is read every time, so a publish shows on the next render.
 */
export function loadSiteProjects(): Promise<ProjectList> {
  sources ??= [
    ...(githubSnapshot ? [snapshotProjectSource(githubSnapshot)] : []),
    ...projectSourcesFromEnv().filter(source => source.source !== 'github'),
  ];
  return loadProjects(sources, { timeoutMs: SOURCE_TIMEOUT_MS });
}
