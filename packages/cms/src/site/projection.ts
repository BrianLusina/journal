/**
 * What packages/cms reads from the Sanity `profile`, `experience` and `siteSettings` documents. Every
 * field named here must exist in the Studio schema (studio/schemaTypes); projection.spec.ts checks it
 * against studio/schema.json. The profile's `contactEmail` is deliberately never selected (no private
 * contact details on any page).
 */
export const PROFILE_PROJECTION = `{
  name,
  headline,
  shortBio,
  location,
  availability,
  workingWith,
  socialLinks[]{ label, url }
}`;

export const EXPERIENCE_PROJECTION = `{
  _id,
  kind,
  title,
  organisation,
  start,
  end,
  location,
  summary,
  highlights,
  stack,
  url
}`;

export const SITE_SETTINGS_PROJECTION = `{
  featuredPosts,
  featuredProjects,
  hero{ headline, intro },
  nav[]{ site, label },
  description
}`;

/** A profile as PROFILE_PROJECTION answers it: a field the document lacks is `null`. */
export type SanityProfile = {
  name: string | null;
  headline: string | null;
  shortBio: string | null;
  location: string | null;
  availability: string | null;
  workingWith: (string | null)[] | null;
  socialLinks: ({ label: string | null; url: string | null } | null)[] | null;
};

export type SanityExperience = {
  _id: string;
  kind: string | null;
  title: string | null;
  organisation: string | null;
  start: string | null;
  end: string | null;
  location: string | null;
  summary: string | null;
  highlights: (string | null)[] | null;
  stack: (string | null)[] | null;
  url: string | null;
};

export type SanitySiteSettings = {
  featuredPosts: number | null;
  featuredProjects: number | null;
  hero: { headline: string | null; intro: string | null } | null;
  nav: ({ site: string | null; label: string | null } | null)[] | null;
  description: string | null;
};
