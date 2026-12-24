import type { ImageRef } from '@brianlusina/media';
import { stableImageId, type Ingest } from '@brianlusina/media/server';
import { parsePortfolioFile, type PortfolioFile } from '../portfolio';
import { collectImageSources } from '../render';
import type { ProjectAdapter, UnifiedProject } from '../types';
import { createGithubClient, type GithubClient } from './client';
import { relativeImagePaths, toProject } from './map';
import {
  blobIdQuery,
  LISTING_QUERY,
  OWNER_LISTING_QUERY,
  PORTFOLIO_TOPIC,
  type ListedRepo,
  type ListingPage,
  type OwnerListingPage,
  GITHUB_OWNER,
} from './query';

export { GITHUB_ORGANISATIONS, GITHUB_OWNER, PORTFOLIO_TOPIC } from './query';

/**
 * GITHUB_PORTFOLIO_TOKEN, or with `organisation`, GITHUB_PORTFOLIO_TOKEN_<ORGANISATION>. An
 * organisation's token is never borrowed from the owner's: its source is opt-in, so one that can't
 * read the organisation never degrades the site.
 */
export function githubTokenFromEnv(
  env: Record<string, string | undefined> = process.env,
  organisation?: string,
): string | undefined {
  const name = organisation ? `GITHUB_PORTFOLIO_TOKEN_${organisation.toUpperCase().replace(/[^A-Z0-9]/g, '_')}` : 'GITHUB_PORTFOLIO_TOKEN';
  return env[name] || undefined;
}

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};
const contentType = (path: string) =>
  CONTENT_TYPES[path.slice(path.lastIndexOf('.') + 1).toLowerCase()] ?? 'application/octet-stream';

/**
 * A failure that a retry may fix (GitHub or Cloudinary didn't answer, an upload failed), unlike
 * invalid content. The build-time snapshot fails on one rather than shipping without the image.
 */
export class RetryableProjectError extends Error {}

/** The token owner's repos, or `organisation`'s. */
async function listRepos(client: GithubClient, organisation: string | undefined): Promise<ListedRepo[]> {
  const repos: ListedRepo[] = [];
  let cursor: string | null = null;
  for (;;) {
    const owner: ListingPage['viewer'] | null = organisation
      ? (await client.graphql<OwnerListingPage>(OWNER_LISTING_QUERY, { owner: organisation, cursor })).repositoryOwner
      : (await client.graphql<ListingPage>(LISTING_QUERY, { cursor })).viewer;
    if (!owner) throw new Error(`GitHub owner ${organisation} not found`);
    const { nodes, pageInfo }: ListingPage['viewer']['repositories'] = owner.repositories;
    repos.push(...nodes);
    if (!pageInfo.hasNextPage) return repos;
    cursor = pageInfo.endCursor;
  }
}

type Entry = { repo: ListedRepo; commit: string; file: PortfolioFile; paths: string[] };

/** A repo as errors name it: `<repo>` for the token owner's, `<owner>/<repo>` for an organisation's. */
const label = (repo: ListedRepo) => (repo.owner.login === GITHUB_OWNER ? repo.name : `${repo.owner.login}/${repo.name}`);

/** Ingests every private repo's images (one query for their blob ids), and returns their refs by repo and path. */
async function ingestPrivateImages(
  client: GithubClient,
  entries: Entry[],
  cloudName: string,
  ingest: Ingest,
  errors: Error[],
): Promise<Map<string, Map<string, ImageRef>>> {
  const refs = new Map(entries.map(e => [e.repo.name, new Map<string, ImageRef>()]));
  const wanted = entries.filter(e => e.paths.length);
  if (!wanted.length) return refs;

  const fail = (repo: ListedRepo, path: string, error: unknown, Kind: new (message: string) => Error = RetryableProjectError) =>
    errors.push(new Kind(`${label(repo)}: image ${path} not ingested: ${(error as Error).message}`));
  const { query, variables } = blobIdQuery(
    wanted.map(e => ({ owner: e.repo.owner.login, name: e.repo.name, commit: e.commit, paths: e.paths })),
  );
  let ids: Record<string, Record<string, { oid: string } | null> | null>;
  try {
    ids = await client.graphql(query, variables);
  } catch (error) {
    for (const e of wanted) for (const path of e.paths) fail(e.repo, path, error);
    return refs;
  }

  await Promise.all(
    wanted.flatMap((entry, i) =>
      entry.paths.map(async (path, j) => {
        const repo = entry.repo.name;
        const oid = ids[`r${i}`]?.[`o${j}`]?.oid;
        // The file names an image the repo doesn't have: invalid content, which a retry won't fix.
        if (!oid) return fail(entry.repo, path, new Error('not found'), Error);
        try {
          const { publicId } = await ingest({
            publicId: stableImageId({ repo, path, oid }),
            load: async () => ({ bytes: await client.blob(entry.repo.owner.login, repo, oid), contentType: contentType(path) }),
          });
          refs.get(repo)!.set(path, { id: path, alt: '', locator: { kind: 'cloudinary', cloudName, publicId } });
        } catch (error) {
          fail(entry.repo, path, error);
        }
      }),
    ),
  );
  return refs;
}

/**
 * Projects from the token owner's repos tagged `portfolio`, or `organisation`'s, each described by
 * its `.portfolio.md`. A private repo's images are ingested into Cloudinary; without `ingest` and
 * `cloudName` they're dropped.
 */
export function createGithubProjectSource(deps: {
  token: string;
  organisation?: string;
  fetch?: typeof fetch;
  cloudName?: string;
  ingest?: Ingest;
}): ProjectAdapter {
  const client = createGithubClient(deps.token, deps.fetch);
  return {
    source: 'github',
    async getProjects({ preview = false } = {}) {
      const errors: Error[] = [];
      const entries: Entry[] = [];
      for (const repo of await listRepos(client, deps.organisation)) {
        if (!repo.repositoryTopics.nodes.some(n => n.topic.name === PORTFOLIO_TOPIC)) continue;
        const commit = repo.defaultBranchRef?.target?.oid;
        if (!repo.portfolio || !commit) {
          errors.push(new Error(`${label(repo)}: .portfolio.md not found`));
          continue;
        }
        // GitHub answers null text for a file it treats as binary, and no text for a directory.
        if (typeof repo.portfolio.text !== 'string') {
          errors.push(new Error(`${label(repo)}: .portfolio.md is not a text file`));
          continue;
        }
        const parsed = parsePortfolioFile(repo.portfolio.text);
        if (!parsed.ok) {
          errors.push(new Error(`${label(repo)}: ${parsed.errors[0]}`));
          continue;
        }
        if (parsed.value.frontmatter.draft && !preview) continue;
        const paths = repo.isPrivate
          ? relativeImagePaths(parsed.value.frontmatter.cover, collectImageSources(parsed.value.body))
          : [];
        entries.push({ repo, commit, file: parsed.value, paths });
      }

      const { cloudName, ingest } = deps;
      const ingested =
        cloudName && ingest
          ? await ingestPrivateImages(client, entries.filter(e => e.repo.isPrivate), cloudName, ingest, errors)
          : new Map<string, Map<string, ImageRef>>();
      const items: UnifiedProject[] = entries.map(e =>
        toProject(e.repo, e.commit, e.file, { cloudName, ingested: ingested.get(e.repo.name) ?? new Map() }),
      );
      return { items, errors };
    },
  };
}
