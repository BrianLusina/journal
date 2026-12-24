import type { ImageRef } from '@brianlusina/media';
import type { PortfolioFile } from '../portfolio';
import { renderMarkdown, type Resolver } from '../render';
import type { UnifiedProject } from '../types';
import { GITHUB_OWNER, type ListedRepo } from './query';

/** The later of `lastReviewed` (YYYY-MM-DD, at midnight UTC) and `pushedAt`, as ISO 8601. */
export function updatedAt(lastReviewed: string, pushedAt: string | null): string {
  const reviewed = Date.parse(`${lastReviewed}T00:00:00.000Z`);
  const pushed = pushedAt ? Date.parse(pushedAt) : Number.NaN;
  return new Date(pushed > reviewed ? pushed : reviewed).toISOString();
}

const ABSOLUTE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/** A path in the repo (decoded, without `.`/`..`), or `null` when it leaves the repo root. */
export function normaliseRepoPath(href: string): string | null {
  let decoded = href;
  try {
    decoded = decodeURIComponent(href);
  } catch {
    // Keep a malformed escape as written.
  }
  const segments: string[] = [];
  for (const segment of decoded.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (!segments.length) return null;
      segments.pop();
    } else segments.push(segment);
  }
  return segments.length ? segments.join('/') : null;
}

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

function isGithubHost(url: string): boolean {
  try {
    // A fully qualified name (`github.com.`) is the same host to a browser.
    const host = new URL(url.startsWith('//') ? `https:${url}` : url).hostname.toLowerCase().replace(/\.$/, '');
    return ['github.com', 'githubusercontent.com'].some(base => host === base || host.endsWith(`.${base}`));
  } catch {
    return true;
  }
}

/** A relative href split into its repo path and its `?query#hash` suffix. */
function splitHref(href: string): { path: string | null; suffix: string } {
  const at = href.search(/[?#]/);
  const [path, suffix] = at === -1 ? [href, ''] : [href.slice(0, at), href.slice(at)];
  return { path: normaliseRepoPath(path), suffix };
}

export type MapOptions = {
  cloudName?: string;
  /** Ingested refs of a private repo's images, by repo path. */
  ingested: Map<string, ImageRef>;
};

function resolver(repo: ListedRepo, commit: string, options: MapOptions): Resolver {
  const refusesGithub = (url: string) => repo.isPrivate && isGithubHost(url);
  return {
    link(href) {
      if (ABSOLUTE.test(href)) return refusesGithub(href) ? null : href;
      if (repo.isPrivate) return null;
      const { path, suffix } = splitHref(href);
      return path && `https://github.com/${repo.owner.login}/${repo.name}/blob/${commit}/${encodePath(path)}${suffix}`;
    },
    image(src) {
      if (ABSOLUTE.test(src)) return refusesGithub(src) ? null : { id: src, alt: '', locator: { kind: 'remote', url: src } };
      const path = splitHref(src).path;
      if (!path) return null;
      if (repo.isPrivate) return options.ingested.get(path) ?? null;
      const source = `https://raw.githubusercontent.com/${repo.owner.login}/${repo.name}/${commit}/${encodePath(path)}`;
      return {
        id: path,
        alt: '',
        locator: options.cloudName ? { kind: 'cloudinary-fetch', cloudName: options.cloudName, source } : { kind: 'remote', url: source },
      };
    },
  };
}

/** The relative image paths a private repo's project needs ingested: its cover and its body's images. */
export function relativeImagePaths(cover: string | undefined, bodySources: string[]): string[] {
  const paths = [cover, ...bodySources]
    .filter((src): src is string => !!src && !ABSOLUTE.test(src))
    .map(src => splitHref(src).path)
    .filter((path): path is string => !!path);
  return [...new Set(paths)];
}

/** `github:<repo>` for the token owner's repos, as before organisations were listed; `github:<owner>/<repo>` otherwise. */
export function projectId(repo: Pick<ListedRepo, 'name' | 'owner'>): string {
  return repo.owner.login === GITHUB_OWNER ? `github:${repo.name}` : `github:${repo.owner.login}/${repo.name}`;
}

export function toProject(repo: ListedRepo, commit: string, file: PortfolioFile, options: MapOptions): UnifiedProject {
  const { frontmatter: fm, body } = file;
  const resolve = resolver(repo, commit, options);
  const cover = fm.cover ? resolve.image(fm.cover) : null;
  return {
    id: projectId(repo),
    source: 'github',
    slug: repo.name.toLowerCase(),
    title: fm.title,
    tagline: fm.tagline,
    summary: fm.summary,
    kind: fm.kind,
    status: fm.status,
    stack: fm.stack,
    year: fm.year,
    lastReviewed: fm.lastReviewed,
    updatedAt: updatedAt(fm.lastReviewed, repo.pushedAt),
    featured: fm.featured ?? false,
    ...(fm.order === undefined ? {} : { order: fm.order }),
    draft: fm.draft ?? false,
    links: repo.isPrivate
      ? Object.fromEntries(Object.entries(fm.links ?? {}).filter(([, url]) => !isGithubHost(url)))
      : { ...fm.links, repo: repo.url },
    ...(repo.isPrivate ? {} : { repo: { stars: repo.stargazerCount, archived: repo.isArchived } }),
    ...(cover ? { cover: { ...cover, alt: fm.title } } : {}),
    bodyHtml: renderMarkdown(body, resolve),
  };
}
