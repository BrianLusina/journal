import { parseDenylist } from '@brianlusina/guards';

/** The pathname of each `<loc>` in a sitemap, de-duplicated and in order. */
export function sitemapPaths(xml: string): string[] {
  const paths = [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].flatMap(([, url]) => {
    try {
      return [new URL(url).pathname];
    } catch {
      return [];
    }
  });

  return [...new Set(paths)];
}

/** The PII denylist from `env`. In CI an empty one throws, so a missing secret fails the run instead of weakening it. */
export function requireDenylist(env: NodeJS.ProcessEnv): string[] {
  const denylist = parseDenylist(env.PII_DENYLIST ?? '');
  if (env.CI && denylist.length === 0) throw new Error('PII_DENYLIST is empty: set the repository secret');

  return denylist;
}
