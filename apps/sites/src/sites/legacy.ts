/** Path segments of the old folio site's URLs (/projects/<segment>), which a project slug must not take. */
export const RESERVED_SLUGS = ['oss', 'work'] as const;

/** True when `slug`, in any case, is an old folio path: its project page can't be reached. */
export const isReservedSlug = (slug: string) => (RESERVED_SLUGS as readonly string[]).includes(slug.toLowerCase());

const LEGACY_PATH = /^\/projects\/(oss|work)(?:\/([^/]+))?\/?$/;

/**
 * Where an old folio URL now lives, or null if the path is not an old one. The old detail URLs carried
 * the owner in their query, which the new slugs make unnecessary.
 */
export function legacyFolioPath(pathname: string): string | null {
  const match = LEGACY_PATH.exec(pathname);
  if (!match) return null;
  const [, kind, name] = match;
  if (name === undefined) return `/?kind=${kind}`;
  try {
    const slug = decodeURIComponent(name);
    return slug.includes('/') ? null : `/projects/${encodeURIComponent(slug.toLowerCase())}`;
  } catch {
    return null;
  }
}
