import type { SanityExperience, SanityProfile, SanitySiteSettings } from './projection';
import {
  SITE_DEFAULTS,
  type ExperienceEntry,
  type Profile,
  type SiteNav,
  type SiteSettings,
  type SocialLink,
} from './types';

const KINDS: ExperienceEntry['kind'][] = ['role', 'education', 'certification'];
const NAV_SITES: SiteNav[number]['site'][] = ['home', 'folio', 'blog'];

const text = (value: string | null | undefined) => value || undefined;
const strings = (values: (string | null)[] | null | undefined) =>
  (values ?? []).filter((value): value is string => Boolean(value));

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** The count from Site settings: an integer from 0 to 12, else the default. */
function count(value: number | null | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 12 ? value : fallback;
}

/** A profile without a name or headline is no profile. Social links must be https. */
export function toProfile(doc: SanityProfile | null): Profile | null {
  if (!doc?.name || !doc.headline) return null;
  const socialLinks: SocialLink[] = [];
  for (const link of doc.socialLinks ?? []) {
    if (link?.label && link.url && isHttps(link.url)) socialLinks.push({ label: link.label, href: link.url });
  }
  return {
    name: doc.name,
    headline: doc.headline,
    shortBio: doc.shortBio ?? '',
    location: text(doc.location),
    availability: text(doc.availability),
    workingWith: strings(doc.workingWith),
    socialLinks,
  };
}

/** Entries missing `kind`, `title`, `organisation` or `start` are left out. */
export function toExperience(docs: SanityExperience[]): ExperienceEntry[] {
  const entries: ExperienceEntry[] = [];
  for (const doc of docs) {
    const kind = KINDS.find(candidate => candidate === doc.kind);
    if (!kind || !doc.title || !doc.organisation || !doc.start) continue;
    entries.push({
      id: doc._id,
      kind,
      title: doc.title,
      organisation: doc.organisation,
      start: doc.start,
      end: text(doc.end),
      location: text(doc.location),
      summary: text(doc.summary),
      highlights: strings(doc.highlights),
      stack: strings(doc.stack),
      url: doc.url && isHttps(doc.url) ? doc.url : undefined,
    });
  }
  return entries;
}

/** No document gives the defaults, an empty hero and an empty nav. */
export function toSiteSettings(doc: SanitySiteSettings | null): SiteSettings {
  const nav: SiteNav = [];
  for (const entry of doc?.nav ?? []) {
    const site = NAV_SITES.find(candidate => candidate === entry?.site);
    if (site && entry?.label) nav.push({ site, label: entry.label });
  }
  return {
    featuredPosts: count(doc?.featuredPosts, SITE_DEFAULTS.featuredPosts),
    featuredProjects: count(doc?.featuredProjects, SITE_DEFAULTS.featuredProjects),
    hero: { headline: text(doc?.hero?.headline), intro: text(doc?.hero?.intro) },
    nav,
    description: text(doc?.description),
  };
}
