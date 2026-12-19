import type { SanityBodyNode } from '../../sanity/projection';

/**
 * What packages/cms reads from a Sanity `project`. Every field named here must exist in the Studio
 * schema (studio/schemaTypes/projectType.ts); projection.spec.ts checks it against studio/schema.json.
 */
export const PROJECT_PROJECTION = `{
  _id,
  title,
  "slug": slug.current,
  tagline,
  summary,
  kind,
  status,
  stack,
  year,
  lastReviewed,
  featured,
  order,
  links{ live, docs },
  cover{ alt, "url": asset->url, "dimensions": asset->metadata.dimensions{ width, height } },
  "body": body[]{ ..., _type == "image" => { "alt": alt, "url": asset->url } }
}`;

/** A project as PROJECT_PROJECTION answers it: a field the document lacks is `null`. */
export type SanityProject = {
  _id: string;
  title: string | null;
  slug: string;
  tagline: string | null;
  summary: string | null;
  kind: string | null;
  status: string | null;
  stack: string[] | null;
  year: number | null;
  lastReviewed: string | null;
  featured: boolean | null;
  order: number | null;
  links: { live?: string | null; docs?: string | null } | null;
  cover: { alt: string | null; url: string | null; dimensions: { width: number; height: number } | null } | null;
  body: SanityBodyNode[] | null;
};
