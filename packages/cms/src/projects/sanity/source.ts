import { querySanity } from '../../sanity/client';
import type { ProjectAdapter, UnifiedProject } from '../types';
import { toProject, validateProject } from './map';
import { PROJECT_PROJECTION, type SanityProject } from './projection';

const QUERY = `*[_type == "project" && defined(slug.current)]${PROJECT_PROJECTION}`;

/**
 * Projects written in Sanity. Always the published perspective (querySanity can't read drafts), so
 * `preview` changes nothing. A document that fails the .portfolio.md schema is reported and left out.
 * Callers check isSanityConfigured() first, as with posts (projectSourcesFromEnv does).
 */
export const sanityProjectSource: ProjectAdapter = {
  source: 'sanity',
  async getProjects() {
    const docs = await querySanity<SanityProject[]>(QUERY, {});
    const items: UnifiedProject[] = [];
    const errors: Error[] = [];
    for (const doc of docs) {
      const result = validateProject(doc);
      if (result.ok) items.push(toProject(doc, result.value));
      else errors.push(new Error(`sanity:${doc._id}: ${result.errors[0]}`));
    }
    return { items, errors };
  },
};
