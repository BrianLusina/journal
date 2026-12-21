import { loadProjects, projectSourcesFromEnv, type ProjectList, type UnifiedProject } from '@brianlusina/cms/projects';
import { RESERVED_SLUGS } from '../sites/legacy';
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
    const reserved = list.items.filter(project => (RESERVED_SLUGS as readonly string[]).includes(project.slug.toLowerCase()));
    for (const project of reserved) console.error(`Folio: project ${project.id} left out: slug "${project.slug}" is reserved`);
    const projects = list.items.filter(project => !project.draft && !reserved.includes(project));
    return { projects, complete, degraded: !complete };
  } catch (error) {
    console.error('Folio: Projects load failed', error);
    return { projects: [], complete: false, degraded: true };
  }
}

/** The live project sources. */
export function folioDepsFromEnv(): FolioDeps {
  return { loadProjects: () => loadProjects(projectSourcesFromEnv()) };
}
