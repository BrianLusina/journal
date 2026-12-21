import { loadProjects, projectSourcesFromEnv, type ProjectList, type UnifiedProject } from '@brianlusina/cms/projects';
import { CONTENT_TIMEOUT_MS, withTimeout } from './timeout';

export type FolioContent = {
  /** Published (non-draft) projects, sorted as loadProjects sorts them. */
  projects: UnifiedProject[];
  /** Every source loaded: a slug not found is truly absent. */
  complete: boolean;
  degraded: boolean;
};

export type FolioDeps = { loadProjects: () => Promise<ProjectList> };

/** Every published project. A failed source leaves the result incomplete and degraded. Never rejects. */
export async function loadFolio(deps: FolioDeps): Promise<FolioContent> {
  try {
    const list = await withTimeout(deps.loadProjects(), CONTENT_TIMEOUT_MS, 'Projects load');
    for (const error of list.errors) console.error('Folio: project content error', error);
    for (const error of list.sourceErrors) console.error('Folio: project source failed', error);
    const complete = list.sourceErrors.length === 0;
    return { projects: list.items.filter(project => !project.draft), complete, degraded: !complete };
  } catch (error) {
    console.error('Folio: Projects load failed', error);
    return { projects: [], complete: false, degraded: true };
  }
}

/** The live project sources. */
export function folioDepsFromEnv(): FolioDeps {
  return { loadProjects: () => loadProjects(projectSourcesFromEnv()) };
}
