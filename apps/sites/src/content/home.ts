import { loadFeaturedPosts, type UnifiedPost } from '@brianlusina/cms';
import { featuredProjects, type ProjectList, type UnifiedProject } from '@brianlusina/cms/projects';
import { isReservedSlug } from '../sites/legacy';
import { loadSiteProjects } from './projects';
import { isSanityConfigured, postSourcesFromEnv } from '@brianlusina/cms/server';
import {
  getExperience,
  getProfile,
  getSiteSettings,
  SITE_DEFAULTS,
  type ExperienceEntry,
  type SiteSettings,
} from '@brianlusina/cms/site';
import { cloudinaryFromEnv, createIngest } from '@brianlusina/media/server';
import { createThumbnailResolver } from './thumbnail';
import { CONTENT_TIMEOUT_MS, withTimeout } from './timeout';

export const DEFAULT_NAME = 'Brian Lusina';

export type FeaturedPost = {
  id: string;
  slug: string;
  title: string;
  category: string;
  publishDate: string;
  thumbnail?: string;
};

export type HomeContent = {
  name: string;
  hero: { headline?: string; intro?: string; workingWith: string[] };
  experience: ExperienceEntry[];
  projects: UnifiedProject[];
  posts: FeaturedPost[];
  /** A section is missing or partial because a source failed; the page must not be cached. */
  degraded: boolean;
};

export type HomeDeps = {
  getProfile: typeof getProfile;
  getExperience: typeof getExperience;
  getSiteSettings: typeof getSiteSettings;
  loadProjects: () => Promise<ProjectList>;
  loadFeaturedPosts: (count: number) => Promise<{ items: UnifiedPost[]; errors: Error[] }>;
  thumbnail: (post: UnifiedPost, signal?: AbortSignal) => Promise<string | undefined>;
};

const budget = <T>(read: Promise<T>, label: string) => withTimeout(read, CONTENT_TIMEOUT_MS, label);

const defaultSettings = (): SiteSettings => ({ ...SITE_DEFAULTS, hero: {}, nav: [] });

/**
 * Everything the home page shows. Each source fails on its own: its section is hidden and the
 * result is `degraded`. Never rejects.
 */
export async function loadHome(deps: HomeDeps): Promise<HomeContent> {
  let degraded = false;
  const fail = (what: string, error: unknown) => {
    degraded = true;
    console.error(`Home: ${what} failed`, error);
  };

  let settings = defaultSettings();
  try {
    settings = await budget(deps.getSiteSettings('home'), 'Site settings read');
  } catch (error) {
    fail('Site settings read', error);
  }

  const [profile, experience, projects, posts] = await Promise.allSettled([
    budget(deps.getProfile(), 'Profile read'),
    budget(deps.getExperience(), 'Experience read'),
    budget(deps.loadProjects(), 'Projects load'),
    budget(deps.loadFeaturedPosts(settings.featuredPosts), 'Posts load'),
  ]);

  if (profile.status === 'rejected') fail('Profile read', profile.reason);
  else if (!profile.value) {
    degraded = true;
    console.error('Home: no Profile document');
  }
  if (experience.status === 'rejected') fail('Experience read', experience.reason);
  if (projects.status === 'rejected') fail('Projects load', projects.reason);
  else {
    for (const error of projects.value.errors) console.error('Home: project content error', error);
    if (projects.value.sourceErrors.length) degraded = true;
    for (const error of projects.value.sourceErrors)
      console.error('Home: project source failed', error);
  }
  if (posts.status === 'rejected') fail('Posts load', posts.reason);
  else if (posts.value.errors.length) {
    degraded = true;
    for (const error of posts.value.errors) console.error('Home: post source failed', error);
  }

  const person = profile.status === 'fulfilled' ? profile.value : null;
  const selectedPosts = posts.status === 'fulfilled' ? posts.value.items : [];

  return {
    name: person?.name ?? DEFAULT_NAME,
    hero: {
      headline: settings.hero.headline ?? person?.headline,
      intro: settings.hero.intro ?? person?.shortBio,
      workingWith: person?.workingWith ?? [],
    },
    experience: experience.status === 'fulfilled' ? experience.value : [],
    projects:
      projects.status === 'fulfilled'
        ? featuredProjects(
            // An old folio path would redirect to a list, not the project: never feature one.
            projects.value.items.filter((project) => !isReservedSlug(project.slug)),
            settings.featuredProjects,
          )
        : [],
    posts: await Promise.all(
      selectedPosts.map(async (post) => {
        // Aborted when the budget runs out, so a slow image fetch doesn't keep running.
        const controller = new AbortController();
        return {
          id: post.id,
          slug: post.slug,
          title: post.title,
          category: post.category ?? '',
          publishDate: post.publishDate,
          // Budgeted like the reads; a failed or slow image falls back to the placeholder.
          thumbnail: await budget(
            deps.thumbnail(post, controller.signal),
            `Thumbnail of post ${post.id}`,
          ).catch((error) => {
            controller.abort(error);
            fail(`Thumbnail of post ${post.id}`, error);
            return undefined;
          }),
        };
      }),
    ),
    degraded,
  };
}

/** The live sources. Without Sanity the Sanity readers resolve to null, [] and the defaults. */
export function homeDepsFromEnv(): HomeDeps {
  const sanity = isSanityConfigured();
  const cloudinary = cloudinaryFromEnv();
  return {
    getProfile: sanity ? getProfile : async () => null,
    getExperience: sanity ? getExperience : async () => [],
    getSiteSettings: sanity ? getSiteSettings : async () => defaultSettings(),
    loadProjects: loadSiteProjects,
    loadFeaturedPosts: (count) => loadFeaturedPosts(postSourcesFromEnv(), count),
    thumbnail: createThumbnailResolver(
      cloudinary && { cloudName: cloudinary.cloudName, ingest: createIngest(cloudinary) },
    ),
  };
}
