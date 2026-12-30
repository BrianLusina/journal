import type { Ingest, IngestImage } from '@brianlusina/media/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createGithubProjectSource, githubTokenFromEnv, RetryableProjectError } from './source';

const COMMIT = '1111111111111111111111111111111111111111';
const BLOB = 'abcdef0123456789abcdef0123456789abcdef01';
const TOKEN = 'test-token';
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47]);

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(resolve(__dirname, `../__fixtures__/github/${name}.json`), 'utf8'));

type Call = { url: string; init: RequestInit; body?: { query: string; variables: Record<string, unknown> } };
let calls: Call[];
const isListing = (body: Call['body']) => !!body && /\b(viewer|repositoryOwner)\b/.test(body.query);

/** The listing fixture as `owner`'s organisation listing: every repo moved to `owner`. */
function orgListing(owner: string): unknown {
  const { data } = fixture('listing') as { data: { viewer: { repositories: { nodes: Array<Record<string, unknown>> } } } };
  for (const node of data.viewer.repositories.nodes) {
    node.owner = { login: owner };
    node.url = String(node.url).replace('/BrianLusina/', `/${owner}/`);
  }
  return { data: { repositoryOwner: data.viewer } };
}

/** A fetch that answers the listing with `pages` (in order), blob-id queries with BLOB, and blob reads with PNG. */
function fakeFetch(...pages: unknown[]): typeof fetch {
  let page = 0;
  return vi.fn(async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    const body = init.body ? (JSON.parse(String(init.body)) as Call['body']) : undefined;
    calls.push({ url, init, body });
    if (url.includes('/git/blobs/')) {
      return Response.json({ content: Buffer.from(PNG).toString('base64'), encoding: 'base64' });
    }
    if (isListing(body)) return Response.json(pages[page++]);
    const data: Record<string, Record<string, { oid: string }>> = {};
    for (const key of Object.keys(body?.variables ?? {}).filter(k => k.startsWith('n'))) {
      const repo: Record<string, { oid: string }> = {};
      for (const e of Object.keys(body?.variables ?? {}).filter(k => k.startsWith(`e${key.slice(1)}_`))) {
        repo[`o${e.split('_')[1]}`] = { oid: BLOB };
      }
      data[`r${key.slice(1)}`] = repo;
    }
    return Response.json({ data });
  }) as typeof fetch;
}

let ingest: ReturnType<typeof vi.fn<Ingest>>;
const loaded: Array<{ publicId: string; bytes: Uint8Array; contentType: string }> = [];

beforeEach(() => {
  calls = [];
  loaded.length = 0;
  ingest = vi.fn<Ingest>(async ({ publicId, load }: IngestImage) => {
    loaded.push({ publicId, ...(await load(new AbortController().signal)) });
    return { publicId, uploaded: true };
  });
});

const list = (doFetch: typeof fetch, options?: { preview?: boolean }, deps: object = { cloudName: 'demo', ingest }) =>
  createGithubProjectSource({ token: TOKEN, fetch: doFetch, ...deps }).getProjects(options);
const byslug = async (slug: string, deps?: object) =>
  (await list(fakeFetch(fixture('listing')), undefined, deps)).items.find(p => p.slug === slug)!;

describe('createGithubProjectSource', () => {
  it('is the github source', () => expect(createGithubProjectSource({ token: TOKEN }).source).toBe('github'));

  it('lists only repos with the portfolio topic', async () =>
    expect((await list(fakeFetch(fixture('listing')))).items.map(p => p.slug)).toEqual(['journal', 'private-app']));

  it('maps a public repo with its URL, stars and absolute links', async () => {
    const journal = await byslug('journal');
    expect(journal.id).toBe('github:journal');
    expect(journal.source).toBe('github');
    expect(journal.links.repo).toBe('https://github.com/BrianLusina/journal');
    expect(journal.repo).toEqual({ stars: 12, archived: false });
    expect(journal.updatedAt).toBe('2026-11-20T10:00:00.000Z');
    expect(journal.bodyHtml).toContain(`href="https://github.com/BrianLusina/journal/blob/${COMMIT}/docs/setup.md"`);
    expect(journal.bodyHtml).toContain('href="https://brianlusina.com"');
    expect(journal.bodyHtml).toContain('https://res.cloudinary.com/demo/image/fetch/');
    expect(journal.cover).toEqual({
      id: 'docs/cover.png',
      alt: 'Journal',
      locator: {
        kind: 'cloudinary-fetch',
        cloudName: 'demo',
        source: `https://raw.githubusercontent.com/BrianLusina/journal/${COMMIT}/docs/cover.png`,
      },
    });
  });

  it("serves a public repo's images from GitHub when Cloudinary is not configured", async () => {
    const journal = await byslug('journal', {});
    expect(journal.cover?.locator).toEqual({
      kind: 'remote',
      url: `https://raw.githubusercontent.com/BrianLusina/journal/${COMMIT}/docs/cover.png`,
    });
  });

  it("hides a private repo's URL, stars and GitHub links", async () => {
    const app = await byslug('private-app');
    expect(app.links.repo).toBeUndefined();
    expect(app.repo).toBeUndefined();
    expect(app.bodyHtml).not.toMatch(/github\.com|githubusercontent\.com/);
    expect(app.bodyHtml).toContain('the design');
    expect(app.bodyHtml).toContain('the issues');
  });

  it('ingests private images under their blob ids', async () => {
    const app = await byslug('private-app');
    const publicId = `github/private-app/docs/arch-${BLOB.slice(0, 12)}`;
    expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ publicId }));
    expect(loaded).toContainEqual({ publicId, bytes: PNG, contentType: 'image/png' });
    expect(app.bodyHtml).toContain(`https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200/${publicId}`);
    expect(app.cover?.locator).toEqual({
      kind: 'cloudinary',
      cloudName: 'demo',
      publicId: `github/private-app/docs/cover-${BLOB.slice(0, 12)}`,
    });
    const blobQuery = calls.find(c => c.body && !isListing(c.body))!;
    expect(blobQuery.body!.variables).toMatchObject({ w0: 'BrianLusina', n0: 'private-app', e0_0: `2222222222222222222222222222222222222222:docs/cover.png` });
    expect(blobQuery.body!.query).not.toContain('private-app');
  });

  it('drops private images when Cloudinary is not configured', async () => {
    const app = await byslug('private-app', {});
    expect(app.bodyHtml).not.toContain('<img');
    expect(app.cover).toBeUndefined();
  });

  it('keeps a project when one image fails to ingest, and reports it', async () => {
    ingest.mockImplementation(async ({ publicId }) => {
      if (publicId.includes('docs/arch')) throw new Error('quota exceeded');
      return { publicId, uploaded: true };
    });
    const { items, errors } = await list(fakeFetch(fixture('listing')));
    const app = items.find(p => p.slug === 'private-app')!;
    expect(app.cover?.locator.kind).toBe('cloudinary');
    expect(app.bodyHtml).not.toContain('<img');
    expect(errors.map(e => e.message)).toContain('private-app: image docs/arch.png not ingested: quota exceeded');
    expect(errors.find(e => e.message.includes('docs/arch.png'))).toBeInstanceOf(RetryableProjectError);
  });

  it("reports every private image as retryable when GitHub won't give their blob ids", async () => {
    const listing = fakeFetch(fixture('listing'));
    const doFetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) =>
      String(init.body ?? '').includes('viewer') ? listing(input, init) : new Response('', { status: 502 }),
    ) as typeof fetch;
    const { errors } = await list(doFetch);
    const images = errors.filter(e => e.message.startsWith('private-app: image'));
    expect(images.length).toBeGreaterThan(0);
    for (const error of images) expect(error).toBeInstanceOf(RetryableProjectError);
  });

  it('reports an image the repo does not have as invalid content, not retryable', async () => {
    const listing = fakeFetch(fixture('listing'));
    const doFetch = vi.fn(async (input: string | URL | Request, init: RequestInit = {}) =>
      String(init.body ?? '').includes('viewer') ? listing(input, init) : Response.json({ data: { r0: { o0: null } } }),
    ) as typeof fetch;
    const { errors } = await list(doFetch);
    const missing = errors.find(e => e.message.endsWith('not ingested: not found'))!;
    expect(missing).toBeInstanceOf(Error);
    expect(missing).not.toBeInstanceOf(RetryableProjectError);
  });

  it('reports a repo with the topic but no file, and lists the rest', async () => {
    const { errors } = await list(fakeFetch(fixture('listing')));
    expect(errors.map(e => e.message)).toContain('no-file: .portfolio.md not found');
  });

  it.each([
    ['binary', { text: null }],
    ['a directory', {}],
  ])('reports a .portfolio.md that is %s, and lists the rest', async (_, portfolio) => {
    const listing = fixture('listing') as { data: { viewer: { repositories: { nodes: Array<Record<string, unknown>> } } } };
    listing.data.viewer.repositories.nodes.find(n => n.name === 'broken')!.portfolio = portfolio;
    const { items, errors } = await list(fakeFetch(listing));
    expect(items.map(p => p.slug)).toEqual(['journal', 'private-app']);
    expect(errors.map(e => e.message)).toContain('broken: .portfolio.md is not a text file');
  });

  it('reports an invalid file, and lists the rest', async () => {
    const { errors } = await list(fakeFetch(fixture('listing')));
    expect(errors.map(e => e.message)).toContainEqual(expect.stringMatching(/^broken: \/kind must be equal/));
    expect(errors).toHaveLength(2);
  });

  it('hides drafts unless previewing', async () => {
    expect((await list(fakeFetch(fixture('listing')))).items.map(p => p.slug)).not.toContain('draft-idea');
    const preview = await list(fakeFetch(fixture('listing')), { preview: true });
    expect(preview.items.find(p => p.slug === 'draft-idea')?.draft).toBe(true);
  });

  it('follows pagination', async () => {
    const { items } = await list(fakeFetch(fixture('listing-page-1'), fixture('listing-page-2')), { preview: true });
    expect(items.map(p => p.slug)).toEqual(['journal', 'draft-idea']);
    const listings = calls.filter(c => c.body?.query.includes('viewer'));
    expect(listings).toHaveLength(2);
    expect(listings[0].body!.variables.cursor).toBeNull();
    expect(listings[1].body!.variables.cursor).toBe('Y3Vyc29yOjE=');
  });

  it('rejects when GitHub answers with an error', async () =>
    expect(list(fakeFetch({ errors: [{ message: 'Bad credentials' }] }))).rejects.toThrow('GitHub GraphQL error: Bad credentials'));

  it('rejects partial data that comes with an error, so a field GitHub failed to resolve is never read as missing', async () =>
    expect(
      list(fakeFetch({ ...(fixture('listing') as object), errors: [{ message: 'Something went wrong' }] })),
    ).rejects.toThrow('GitHub GraphQL error: Something went wrong'));

  it('rejects when the request fails', async () => {
    const failing = vi.fn(async () => new Response('', { status: 502 })) as unknown as typeof fetch;
    await expect(list(failing)).rejects.toThrow('GitHub GraphQL request failed: 502');
  });

  it("lists the token owner's repos through viewer", async () => {
    await list(fakeFetch(fixture('listing')));
    const listing = calls.find(c => isListing(c.body))!;
    expect(listing.body!.query).toContain('viewer');
    expect(listing.body!.query).toContain('ownerAffiliations: OWNER');
  });

  it('sends the token only to api.github.com', async () => {
    await list(fakeFetch(fixture('listing')));
    expect(calls.length).toBeGreaterThan(2);
    for (const { url, init } of calls) {
      expect(url.startsWith('https://api.github.com/')).toBe(true);
      expect(new Headers(init.headers).get('authorization')).toBe(`Bearer ${TOKEN}`);
    }
  });
});

describe('createGithubProjectSource for an organisation', () => {
  const org = (doFetch: typeof fetch, deps: object = { cloudName: 'demo', ingest }) =>
    createGithubProjectSource({ token: TOKEN, organisation: 'SanctumLabs', fetch: doFetch, ...deps }).getProjects();

  it("lists the organisation's repos through repositoryOwner, without filtering by affiliation", async () => {
    const { items } = await org(fakeFetch(orgListing('SanctumLabs')));
    expect(items.map(p => p.id)).toEqual(['github:SanctumLabs/journal', 'github:SanctumLabs/private-app']);
    expect(items.map(p => p.slug)).toEqual(['journal', 'private-app']);
    const listing = calls.find(c => isListing(c.body))!;
    expect(listing.body!.query).toContain('repositoryOwner(login: $owner)');
    expect(listing.body!.query).not.toContain('ownerAffiliations');
    expect(listing.body!.variables).toEqual({ owner: 'SanctumLabs', cursor: null });
  });

  it("links to the organisation's repo", async () => {
    const journal = (await org(fakeFetch(orgListing('SanctumLabs')))).items.find(p => p.slug === 'journal')!;
    expect(journal.links.repo).toBe('https://github.com/SanctumLabs/journal');
    expect(journal.bodyHtml).toContain(`href="https://github.com/SanctumLabs/journal/blob/${COMMIT}/docs/setup.md"`);
  });

  it("reads a private repo's images from the organisation", async () => {
    await org(fakeFetch(orgListing('SanctumLabs')));
    const blobQuery = calls.find(c => c.body && !isListing(c.body))!;
    expect(blobQuery.body!.variables).toMatchObject({ w0: 'SanctumLabs', n0: 'private-app' });
    expect(blobQuery.body!.query).not.toContain('SanctumLabs');
    const blobs = calls.filter(c => c.url.includes('/git/blobs/'));
    expect(blobs.length).toBeGreaterThan(0);
    for (const { url } of blobs) expect(url).toMatch(/^https:\/\/api\.github\.com\/repos\/SanctumLabs\/private-app\/git\/blobs\//);
  });

  it('names repos with their owner in errors', async () => {
    const { errors } = await org(fakeFetch(orgListing('SanctumLabs')));
    expect(errors.map(e => e.message)).toContain('SanctumLabs/no-file: .portfolio.md not found');
  });

  it('rejects when GitHub knows no such owner', async () =>
    expect(org(fakeFetch({ data: { repositoryOwner: null } }))).rejects.toThrow('GitHub owner SanctumLabs not found'));
});

describe('githubTokenFromEnv', () => {
  it('reads GITHUB_PORTFOLIO_TOKEN', () => expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN: 't' })).toBe('t'));
  it('is undefined when unset or empty', () => {
    expect(githubTokenFromEnv({})).toBeUndefined();
    expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN: '' })).toBeUndefined();
  });
  it("reads only an organisation's own token for it", () => {
    expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN: 't', GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: 'o' }, 'SanctumLabs')).toBe('o');
    expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN: 't' }, 'SanctumLabs')).toBeUndefined();
    expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN: 't', GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: '' }, 'SanctumLabs')).toBeUndefined();
    expect(githubTokenFromEnv({ GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS: 'o' })).toBeUndefined();
  });
});
