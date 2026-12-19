import { validatePortfolioFrontmatter, type PortfolioFrontmatter, type Validation } from '../portfolio';
import { renderMarkdown, type Resolver } from '../render';
import type { UnifiedProject } from '../types';
import { toMarkdown } from '../../sanity/markdown';
import type { SanityProject } from './projection';

const ABSOLUTE = /^[a-z][a-z0-9+.-]*:/i;

// Links pass unchanged; a relative one has nothing to be relative to, so it becomes text. Images
// are on Sanity's CDN.
const resolver: Resolver = {
  link: href => (ABSOLUTE.test(href) ? href : null),
  image: src => (ABSOLUTE.test(src) ? { id: src, alt: '', locator: { kind: 'sanity', url: src } } : null),
};

/** Without `null` and `undefined` values, so an unset Sanity field reads as absent. */
function present<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null && v !== undefined)) as Partial<T>;
}

/** The document's frontmatter fields (all but `cover`), validated against the .portfolio.md schema. */
export function validateProject(doc: SanityProject): Validation<PortfolioFrontmatter> {
  const { title, tagline, summary, kind, status, stack, year, lastReviewed, featured, order, links } = doc;
  const fields = present({ title, tagline, summary, kind, status, stack, year, lastReviewed, featured, order });
  return validatePortfolioFrontmatter({ ...fields, ...(links ? { links: present(links) } : {}) });
}

export function toProject(doc: SanityProject, fm: PortfolioFrontmatter): UnifiedProject {
  const cover = doc.cover?.url
    ? {
        id: `sanity:${doc._id}:cover`,
        alt: doc.cover.alt || fm.title,
        ...(doc.cover.dimensions ? { width: doc.cover.dimensions.width, height: doc.cover.dimensions.height } : {}),
        locator: { kind: 'sanity' as const, url: doc.cover.url },
      }
    : undefined;
  return {
    id: `sanity:${doc._id}`,
    source: 'sanity',
    slug: doc.slug,
    title: fm.title,
    tagline: fm.tagline,
    summary: fm.summary,
    kind: fm.kind,
    status: fm.status,
    stack: fm.stack,
    year: fm.year,
    lastReviewed: fm.lastReviewed,
    updatedAt: `${fm.lastReviewed}T00:00:00.000Z`,
    featured: fm.featured ?? false,
    ...(fm.order === undefined ? {} : { order: fm.order }),
    draft: false,
    links: { ...fm.links },
    ...(cover ? { cover } : {}),
    bodyHtml: renderMarkdown(toMarkdown(doc.body ?? []), resolver),
  };
}
