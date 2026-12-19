# Projects, media and revalidation (P9) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Projects from GitHub `.portfolio.md` files and Sanity reach a typed, sorted `UnifiedProject` list with images delivered through Cloudinary, and a content change anywhere invalidates the cached responses that show it.

**Architecture:**
- **The `.portfolio.md` contract** is a JSON Schema in `packages/cms`. One parser validates it in three places: the GitHub source, the Sanity source and the reusable CI workflow.
- **Project sources** live behind a new entry, `@brianlusina/cms/projects`, so the blog's functions never load them. Each source renders its Markdown to sanitised HTML with markdown-it and sanitize-html. The cms CommonJS guard rules out the unified/remark stack. (sanitize-html is ES-only from 2.17.6, so the guard exempts the projects-only dependencies and instead checks they're imported only under `src/projects`, and that the blog never imports the projects entry.)
- **`packages/media`** builds Cloudinary delivery URLs from an `ImageRef`, and ingests private-repo images under content-hashed ids.
- **Freshness:** responses carry Vercel cache tags. A shared revalidate handler, mounted in each Vercel project, maps a webhook payload to tags and calls `invalidateByTag`.

**Tech Stack:** bun 1.3 workspaces, TypeScript, Vitest, Astro 7 on `@astrojs/vercel`, Vercel Node functions (blog), markdown-it 15, sanitize-html 2.18, yaml 2.9, ajv 8 with ajv-formats 3, `@vercel/functions` 3 (`invalidateByTag`), Sanity Studio schema, GitHub GraphQL and REST APIs, Cloudinary Upload API, GitHub Actions (`workflow_call`).

**Spec:** `docs/superpowers/specs/2026-11-10-sites-design.md` (§6.1–§6.3, §6.8, §9.4). **Issues:** #936, #937, #938, #933. **Roadmap:** `docs/superpowers/plans/2026-11-12-sites-roadmap.md`, row P9.

## Delivery

Two PRs, in order. Each leaves `develop` working:
- **PR A (Tasks 1–2, #936):** the `.portfolio.md` schema, template, reusable workflow and docs. Brian can start opting repos in once it merges, so it goes first. Until PR B deploys, the workflow's revalidate call answers 404 on a push. The docs say so.
- **PR B (Tasks 3–9, #933, #937, #938):** media, the project model and sources, revalidation.

## Rulings in this plan (check these)

1. **Cache tags instead of ISR `bypassToken`.** `apps/sites` has no ISR by design (`docs/ARCHITECTURE.md`: home and folio share paths across hostnames), so spec §6.7–§6.8's `bypassToken` has nothing to act on.
   - **How it works:** responses carry `Vercel-Cache-Tag`, and the revalidate endpoint calls `invalidateByTag` from `@vercel/functions`. Tags are scoped to one Vercel project, so the endpoint is mounted in both projects, and Sanity and Contentful each get one webhook per project.
   - **What changes from the issue:** the endpoint answers with the tags it invalidated, not paths.
   - **Tag vocabulary:** coarse, one tag per content type (`posts`, `projects`). The site is small enough that invalidating every post or project response costs nothing.
2. **Notion image ingest moves to P10.** Nothing in P9 renders a Notion image: the blog keeps its own behaviour, an anti-goal. `packages/media` ships a generic `createIngest`, and P10 wires Notion thumbnails into it for the home page's featured posts.
3. **Sanity and Contentful images stay on their own CDNs,** behind the same `imageUrl` helper. Spec §6.3 leaves this to the builder. It saves Cloudinary credits.
4. **`ImageRef.width` and `height` are optional.** GitHub images have no known size without downloading them. Sanity supplies dimensions.
5. **`kind` is a closed enum:** `oss`, `work`, `library`, `tool`, `mobile`, `web`. Folio filters need known values, and adding a kind is a schema change.
6. **`act` for local runs, CI for the gate.**
   - The reusable workflow keeps all its logic in a unit-tested script.
   - A self-test workflow in this repo calls it for the pass case and runs the script on the fail and stale fixtures. Only the revalidate step is untested in CI; Task 9 has its manual check.
   - `act` (Brian's request, 2026-12-08) runs the same self-test locally: a checked-in `.actrc`, a root script and docs. It is a developer convenience, not a CI step, because it needs Docker.
7. **Logging goes to `console` (Vercel logs), not Sentry,** because `apps/sites` has no Sentry until P12 (#941).
8. **Mermaid blocks render as code.**
9. **Draft preview:** the GitHub source honours `{ preview: true }` (it shows `draft: true` files). Sanity drafts come with P13's draft preview, since the Sanity client forces the `published` perspective.
10. **Slugs:**
    - a GitHub project's slug is its repo name, lowercased; a Sanity project's is its `slug` field;
    - on a clash, the GitHub project wins and the clash is reported.

## Global Constraints

- **CommonJS:** every runtime dependency of `packages/cms` and `packages/media` loads as CommonJS without `require(esm)`, so `packages/cms/dependencies.spec.ts` must pass. The blog's functions `require()` the cms entries.
- **The blog never loads project code:** `packages/cms/server.ts` must not import anything under `src/projects/`.
- **Server-only secrets.** No `VITE_` or `PUBLIC_` prefix, and no value in any browser bundle:
  - `GITHUB_PORTFOLIO_TOKEN`
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - `REVALIDATE_SECRET`
- **Selection:** owner `BrianLusina`; topic `portfolio`; file `.portfolio.md` at the repo root.
- **Frontmatter fields:**
  - required: `title`, `tagline`, `summary`, `kind`, `status` (`live`, `maintained`, `archived`, `wip`), `stack` (list), `year`, `lastReviewed` (date);
  - optional: `featured` (bool), `order` (int), `links` (`live`, `docs`), `cover` (repo-relative path), `draft` (bool).
- **Staleness:** a `.portfolio.md` fails CI when `lastReviewed` is more than 6 months old.
- **Private repos:** no repo URL, stars or other repo metadata, and no image or link served from a GitHub URL.
- **The blog:** no change a reader could notice.
- **Tests:**
  - no network in unit tests;
  - ≥ 85% line coverage per package and app;
  - every component, page and integration has its own directory with colocated specs (`AGENTS.md`).
- **Commits:**
  - commitlint: the subject is not sentence-case, and the header is ≤ 100 characters;
  - end with the `Co-Authored-By` and `Claude-Session` trailers;
  - never name a model.

## Review Focus

1. **A malformed `.portfolio.md`:** a CRLF file, a BOM, no closing `---`, YAML that parses to a non-object, or an unquoted date such as `30/11/2026`. Each is reported as invalid with a readable message and never crashes the source. Task 1 tests these.
2. **A private repo body that leaks GitHub:** a relative link, a raw HTML `<img src="./x.png">`, or an absolute `raw.githubusercontent.com` image. None of these may produce a GitHub URL in `bodyHtml`. Tasks 4 and 5 test these.
3. **Bad revalidate credentials:** no `Authorization` header, a wrong secret of a different length, or `REVALIDATE_SECRET` unset. These answer 401, 401 and 503 respectively, and never call `invalidate`. Task 8 tests these.
4. **One image failing:** Cloudinary down or misconfigured while ingesting one private image. The project is still listed without that image, the error is reported, and the GitHub source doesn't fail. Task 5 tests this.
5. **Slug clash:** GitHub repo `Foo` and a Sanity project with slug `foo`. One project is listed and one error is reported. Task 7 tests this.

---

## File structure

```
packages/cms/
  projects.ts                          new entry: @brianlusina/cms/projects (server-only)
  scripts/check-portfolio.ts           CLI the reusable workflow runs
  src/projects/
    portfolio.schema.json              the published contract
    portfolio.ts                       parse + validate + staleness
    check.ts                           problems for one file (CLI + workflow)
    types.ts                           UnifiedProject, ProjectAdapter
    render.ts                          Markdown -> sanitised HTML, link/image resolution
    aggregate.ts                       merge, dedupe, sort, sources from env
    github/{query.ts,client.ts,map.ts,source.ts}
    sanity/{projection.ts,map.ts,source.ts}
    __fixtures__/                      .portfolio.md files, recorded GraphQL + Sanity JSON
packages/media/                        new package
  index.ts                             browser-safe: ImageRef, imageUrl
  server.ts                            server-only: Cloudinary config, ingest, stable ids
  src/{ref.ts,cloudinary.ts}
packages/server/src/revalidate/revalidate.ts   handler + payload -> tags
apps/sites/src/pages/home/api/revalidate.ts
apps/blog/api/revalidate.ts
studio/schemaTypes/projectType.ts
.github/workflows/portfolio.yml        reusable (workflow_call)
.github/workflows/portfolio-selftest.yml
docs/portfolio/{README.md,template.portfolio.md}
```

---

## PR A: the `.portfolio.md` contract (#936)

### Task 1: Schema, parser and staleness

**Files:**
- Create: `packages/cms/src/projects/portfolio.schema.json`, `packages/cms/src/projects/portfolio.ts`, `packages/cms/src/projects/portfolio.spec.ts`, `packages/cms/src/projects/__fixtures__/*.portfolio.md`, `packages/cms/projects.ts`
- Modify: `packages/cms/package.json` (dependencies `yaml@^2.9.1`, `ajv@^8.20.0`, `ajv-formats@^3.0.1`), `packages/cms/tsconfig.json` (`resolveJsonModule: true` if not set)

**Interfaces:**
- Produces (exported from `packages/cms/projects.ts`):
  ```ts
  export type PortfolioKind = 'oss' | 'work' | 'library' | 'tool' | 'mobile' | 'web';
  export type PortfolioStatus = 'live' | 'maintained' | 'archived' | 'wip';
  export type PortfolioFrontmatter = {
    title: string; tagline: string; summary: string; kind: PortfolioKind; status: PortfolioStatus;
    stack: string[]; year: number; lastReviewed: string /* YYYY-MM-DD */;
    featured?: boolean; order?: number; links?: { live?: string; docs?: string }; cover?: string; draft?: boolean;
  };
  export type PortfolioFile = { frontmatter: PortfolioFrontmatter; body: string };
  export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };
  export const STALE_AFTER_MONTHS = 6;
  export function validatePortfolioFrontmatter(data: unknown): Validation<PortfolioFrontmatter>;
  export function parsePortfolioFile(text: string): Validation<PortfolioFile>;
  export function isStale(lastReviewed: string, today: Date): boolean;
  ```

**Schema rules:**
- JSON Schema draft 2020-12 with `"$id": "https://raw.githubusercontent.com/BrianLusina/journal/develop/packages/cms/src/projects/portfolio.schema.json"`.
- `additionalProperties: false`, at the top level and in `links`, so a typo such as `lastreviewed` fails.
- Every string has `minLength: 1`.
- `stack`: `minItems: 1`, `uniqueItems: true`.
- `year`: integer, 1990–2100.
- `lastReviewed`: `format: "date"`.
- `links.live` and `links.docs`: `format: "uri"` with `pattern: "^https://"`.
- `cover`: `pattern: "^(?!/)(?!.*(^|/)\\.\\.(/|$)).+"` (repo-relative, no `..`).
- Each property has a `description`, for editor hover help.

**Parsing:**
- Strip a BOM and normalise CRLF.
- Frontmatter is the text between a first line `---` and the next line `---`.
- Parse with `yaml` (core schema, so dates stay strings).
- Validate with Ajv (`allErrors: true`) plus `ajv-formats`.
- Format each error as `` `${instancePath || '/'} ${message}` ``, plus `additionalProperty` or `allowedValues` when Ajv gives them.

- [ ] **Step 1: Write the failing tests** in `portfolio.spec.ts`. Fixtures are files in `__fixtures__/`: `valid.portfolio.md` (every field) and `minimal.portfolio.md` (required fields only).
  ```ts
  it('parses a valid file into frontmatter and body', () => {
    const result = parsePortfolioFile(fixture('valid.portfolio.md'));
    expect(result).toMatchObject({ ok: true, value: { frontmatter: { title: 'Journal', kind: 'oss', stack: ['TypeScript', 'React'], lastReviewed: '2026-11-30' } } });
    expect(result.ok && result.value.body.trimStart()).toMatch(/^## Problem/);
  });
  it('accepts CRLF line endings and a BOM', () => expect(parsePortfolioFile('﻿' + fixture('minimal.portfolio.md').replace(/\n/g, '\r\n')).ok).toBe(true));
  it.each([
    ['no frontmatter', '# Title only', /frontmatter/],
    ['no closing ---', '---\ntitle: x\n', /frontmatter/],
    ['frontmatter that is not a mapping', '---\n- a\n---\n', /\/ must be object/],
    ['a missing required field', withoutKey('lastReviewed'), /must have required property 'lastReviewed'/],
    ['an unknown kind', withKey('kind', 'website'), /\/kind must be equal to one of the allowed values/],
    ['an unknown key', withKey('lastreviewed', '2026-01-01'), /must NOT have additional properties.*lastreviewed/],
    ['a date in another format', withKey('lastReviewed', '30/11/2026'), /\/lastReviewed must match format "date"/],
    ['a cover outside the repo', withKey('cover', '../x.png'), /\/cover must match pattern/],
    ['an absolute cover path', withKey('cover', '/x.png'), /\/cover must match pattern/],
    ['a non-https live link', withKey('links', { live: 'http://x.dev' }), /\/links\/live must match pattern/],
    ['an empty stack', withKey('stack', []), /\/stack must NOT have fewer than 1 items/],
  ])('rejects %s', (_, text, error) => {
    const result = parsePortfolioFile(text);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.join('\n')).toMatch(error);
  });
  it.each([
    ['2026-06-08', '2026-12-08', false], // exactly 6 months: not yet stale
    ['2026-06-07', '2026-12-08', true],
    ['2026-08-31', '2027-02-28', false], // month end clamps
    ['2026-08-31', '2027-03-01', true],
    ['2027-01-01', '2026-12-08', false], // a future date is not stale
  ])('isStale(%s) on %s is %s', (lastReviewed, today, stale) => expect(isStale(lastReviewed, new Date(`${today}T12:00:00Z`))).toBe(stale));
  ```
  `withKey(key, value)` and `withoutKey(key)` rebuild `minimal.portfolio.md` with one field changed. They are test helpers in the spec file.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/cms test -- portfolio`
  Expected: FAIL, because `parsePortfolioFile` does not exist.

- [ ] **Step 3: Implement.**
  - Write the schema and `portfolio.ts` as specified above.
  - `isStale` compares in UTC. It adds `STALE_AFTER_MONTHS` calendar months to `lastReviewed`, clamping the day to the target month's last day. It returns `today > that date`, comparing dates, not times.
  - Create `packages/cms/projects.ts`, exporting the Interfaces above with this header comment: `// Server-only: project sources, rendering and the .portfolio.md contract. The blog never imports this entry.`

- [ ] **Step 4: Run the package's tests, including the CommonJS guard for the three new dependencies.**
  Run: `bun install && bun run --filter @brianlusina/cms test && bun run --filter @brianlusina/cms typecheck`
  Expected: PASS, including `runtime dependencies › yaml|ajv|ajv-formats loads as CommonJS`.

- [ ] **Step 5: Commit.**
  ```bash
  git add packages/cms bun.lock
  git commit -m "feat(cms): add the .portfolio.md schema and parser"
  ```

### Task 2: Template, check script, reusable workflow and docs

**Files:**
- Create: `packages/cms/src/projects/check.ts`, `packages/cms/src/projects/check.spec.ts`, `packages/cms/scripts/check-portfolio.ts`, `docs/portfolio/template.portfolio.md`, `docs/portfolio/README.md`, `.github/workflows/portfolio.yml`, `.github/workflows/portfolio-selftest.yml`, `packages/cms/src/projects/__fixtures__/stale.portfolio.md`, `packages/cms/src/projects/__fixtures__/invalid.portfolio.md`
- Create: `.actrc`
- Modify: `packages/cms/projects.ts` (export `checkPortfolio`), `package.json` (root script `act:portfolio`), `docs/ARCHITECTURE.md` (a "Testing workflows locally" paragraph)

**Interfaces:**
- Consumes: `parsePortfolioFile` and `isStale` (Task 1).
- Produces: `export function checkPortfolio(text: string | null, today: Date): string[]`. It returns every problem, and an empty list means the file passes. `null` means the file is missing.
- Produces: the CLI `bun packages/cms/scripts/check-portfolio.ts <file> [--today YYYY-MM-DD]`.
  - It exits 0 when there are no problems.
  - Otherwise it prints one `::error file=<file>::<problem>` line per problem and exits 1.
- Produces: the reusable workflow `BrianLusina/journal/.github/workflows/portfolio.yml`.
  - Inputs: `file` (default `.portfolio.md`), `revalidate-url` (default `https://brianlusina.com/api/revalidate`), `today` (default `''`; tests only).
  - Optional secret: `PORTFOLIO_REVALIDATE_SECRET`.

**Exact copy:**
- Missing file: `.portfolio.md not found at the repo root`.
- Stale file: `` `lastReviewed is ${lastReviewed}, more than 6 months ago: check the write-up is still true, then update lastReviewed` ``.

- [ ] **Step 1: Write the failing tests** in `check.spec.ts`:
  ```ts
  const today = new Date('2026-12-08T12:00:00Z');
  it('passes the template', () => expect(checkPortfolio(read('docs/portfolio/template.portfolio.md'), new Date('2026-12-01T00:00:00Z'))).toEqual([]));
  it('reports a missing file', () => expect(checkPortfolio(null, today)).toEqual(['.portfolio.md not found at the repo root']));
  it('reports schema problems', () => expect(checkPortfolio(fixture('invalid.portfolio.md'), today).join('\n')).toMatch(/\/kind must be equal to one of the allowed values/));
  it('reports a stale file', () => expect(checkPortfolio(fixture('stale.portfolio.md'), today)).toEqual(['lastReviewed is 2026-05-01, more than 6 months ago: check the write-up is still true, then update lastReviewed']));
  ```

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/cms test -- check`
  Expected: FAIL, because `checkPortfolio` is not defined.

- [ ] **Step 3: Implement `checkPortfolio`, the CLI, and the template.**
  - **The template:**
    - its frontmatter has every field, with `lastReviewed: 2026-12-01` and a comment per optional field;
    - the first line is `# yaml-language-server: $schema=<the schema $id>`, which YAML treats as a comment;
    - body headings: `## Problem`, `## Approach`, `## Architecture`, `## Outcome`, one line of guidance under each.
  - **The CLI:** reads the file and treats a nonexistent file as `null`. `--today` defaults to now.

- [ ] **Step 4: Write `.github/workflows/portfolio.yml`.** It has one job, `check`, on `ubuntu-latest`:
  1. `actions/checkout@v4` of the caller repo into `project/`.
  2. `actions/checkout@v4` of `BrianLusina/journal` at `${{ job.workflow_sha }}` into `journal/`, so a caller pinned to a ref gets that ref's schema and script. There is no `github.sha` fallback, since that names the caller's commit, not this repo's. If `job.workflow_sha` is empty (`act` may not set the newer `job` context), checkout uses this repo's default branch and a step warns; on GitHub it is always set.
     - `job.workflow_sha` is the commit of the workflow that defines this job (GitHub changelog, August 2026). `github.workflow_sha` would name the caller's own commit.
     - If actionlint 1.7.7 doesn't know `job.workflow_sha` yet, use the newest actionlint release that does. If none does, add a `# actionlint` ignore comment that names this line, and say why.
  3. `oven-sh/setup-bun@v2` with `bun-version: 1.3.14`.
  4. In `journal/`: `bun install --frozen-lockfile --filter @brianlusina/cms`.
  5. Run `bun journal/packages/cms/scripts/check-portfolio.ts "project/${{ inputs.file }}"`, adding `--today "${{ inputs.today }}"` when the input is set.
  6. Revalidate, only when the event is a push to the default branch:
     - condition: `if: github.event_name == 'push' && github.ref == format('refs/heads/{0}', github.event.repository.default_branch)`;
     - with the secret empty: print `::error::PORTFOLIO_REVALIDATE_SECRET is not set, so the sites were not told about this change` and exit 1;
     - otherwise run `curl -fsS --retry 3 --max-time 20 -X POST -H "Authorization: Bearer $SECRET" -H 'Content-Type: application/json' -d "{\"source\":\"github\",\"repo\":\"$REPO\"}" "$URL"`;
     - pass values through `env:`, never interpolated into the script: `SECRET`, `REPO: ${{ github.event.repository.name }}` and `URL: ${{ inputs.revalidate-url }}`.

  Set `permissions: contents: read`.

- [ ] **Step 5: Write `.github/workflows/portfolio-selftest.yml`.** It runs on `pull_request` and on `push` to `develop`, with the paths `.github/workflows/portfolio*.yml`, `packages/cms/**` and `docs/portfolio/**`. It has three jobs:
  - `lint`: `docker://rhysd/actionlint:1.7.7` with the args `-color .github/workflows/portfolio.yml .github/workflows/portfolio-selftest.yml`.
  - `pass`: `uses: ./.github/workflows/portfolio.yml` with `file: docs/portfolio/template.portfolio.md` and `today: '2026-12-01'`.
  - `fail-and-stale`:
    - install as in step 4;
    - run `! bun packages/cms/scripts/check-portfolio.ts packages/cms/src/projects/__fixtures__/invalid.portfolio.md`;
    - run `! bun packages/cms/scripts/check-portfolio.ts packages/cms/src/projects/__fixtures__/stale.portfolio.md --today 2026-12-08`.

- [ ] **Step 5b: Add `act` for local runs.**
  - `.actrc` contains `-P ubuntu-latest=catthehacker/ubuntu:act-latest` and `--container-architecture linux/amd64`.
  - The root `package.json` gets `"act:portfolio": "act pull_request -W .github/workflows/portfolio-selftest.yml"`.
  - `docs/ARCHITECTURE.md` gets a "Testing workflows locally" paragraph:
    - install `act` (`brew install act`, or `gh extension install nektos/gh-act`) and run Docker;
    - run `bun run act:portfolio`, or `act -W <workflow> -j <job>` for one job;
    - `act` doesn't run jobs exactly as GitHub does (no `job` context fields it doesn't know, no secrets unless passed with `--secret`), so CI stays the gate.

- [ ] **Step 6: Write `docs/portfolio/README.md`.** It covers:
  - **Opting a repo in:**
    1. add the `portfolio` topic;
    2. copy the template to `.portfolio.md` at the root;
    3. add the caller workflow;
    4. add the `PORTFOLIO_REVALIDATE_SECRET` repo secret (its value is production's `REVALIDATE_SECRET` on the sites project).
  - **The fields table:** the schema's descriptions.
  - **Private repos:** they show no repo link or stars, and their images are copied to Cloudinary.
  - **Until PR B is deployed,** the revalidate step gets a 404 on default-branch pushes.
  - **The caller snippet, verbatim:**
  ```yaml
  name: Portfolio
  on:
    push:
      branches: [main] # this repo's default branch
      paths: ['.portfolio.md']
    pull_request:
      paths: ['.portfolio.md']
    schedule:
      - cron: '17 6 * * 1' # weekly, so a stale write-up fails even when nothing changes
    workflow_dispatch:
  permissions:
    contents: read
  jobs:
    portfolio:
      uses: BrianLusina/journal/.github/workflows/portfolio.yml@develop
      secrets:
        PORTFOLIO_REVALIDATE_SECRET: ${{ secrets.PORTFOLIO_REVALIDATE_SECRET }}
  ```

- [ ] **Step 7: Run the tests, the CLI cases and actionlint locally.**
  Run:
  - `bun run --filter @brianlusina/cms test`
  - `bun packages/cms/scripts/check-portfolio.ts docs/portfolio/template.portfolio.md --today 2026-12-01; echo $?`
  - `bun packages/cms/scripts/check-portfolio.ts packages/cms/src/projects/__fixtures__/stale.portfolio.md --today 2026-12-08; echo $?`
  - `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.7 .github/workflows/portfolio.yml .github/workflows/portfolio-selftest.yml`. If Docker is unavailable, run actionlint from its release binary.

  Expected:
  - the tests pass;
  - the template run prints `0`;
  - the stale run prints the `::error` line, then `1`;
  - actionlint prints no findings. The `pass` job in CI is what proves the schema checkout at `job.workflow_sha` works.

  Then, where Docker and `act` are available, run `bun run act:portfolio`. Expected: the `pass` and `fail-and-stale` jobs succeed. Record the result, or why it couldn't run, in the ledger.

- [ ] **Step 8: Commit, then open PR A.**
  ```bash
  git add packages/cms docs/portfolio docs/ARCHITECTURE.md .github/workflows/portfolio.yml .github/workflows/portfolio-selftest.yml .actrc package.json
  git commit -m "feat(cms): add the portfolio template, check script and reusable workflow"
  ```
  The `portfolio-selftest` checks must pass on the PR.

---

## PR B: media, projects and revalidation (#933, #937, #938)

### Task 3: `packages/media`

**Files:**
- Create: `packages/media/{package.json,tsconfig.json,vitest.config.ts,README.md,index.ts,server.ts}`. Copy `packages/flags`' scaffolding: no runtime dependencies, CommonJS tsconfig, 85% thresholds.
- Create: `packages/media/src/ref.ts` and `ref.spec.ts`, `packages/media/src/cloudinary.ts` and `cloudinary.spec.ts`.
- Modify: `docs/ARCHITECTURE.md`, which gets a "Media" section (step 6).

**Interfaces:**
- Produces from `@brianlusina/media` (browser-safe):
  ```ts
  export type ImageLocator =
    | { kind: 'cloudinary'; cloudName: string; publicId: string }   // ingested
    | { kind: 'cloudinary-fetch'; cloudName: string; source: string } // public remote URL, delivered through Cloudinary
    | { kind: 'sanity'; url: string }                                 // Sanity's CDN
    | { kind: 'remote'; url: string };                                // as is from its own host: an absolute image, or any image without Cloudinary
  export type ImageRef = { id: string; alt: string; width?: number; height?: number; locator: ImageLocator };
  export type ImageFormat = 'auto' | 'webp' | 'avif' | 'jpg' | 'png';
  export function imageUrl(ref: ImageRef, options?: { width?: number; format?: ImageFormat }): string;
  ```
- Produces from `@brianlusina/media/server` (server-only):
  ```ts
  export type CloudinaryConfig = { cloudName: string; apiKey: string; apiSecret: string };
  export const CLOUDINARY_TIMEOUT_MS = 5_000;
  export function cloudinaryFromEnv(env?: Record<string, string | undefined>): CloudinaryConfig | undefined;
  export function signParams(params: Record<string, string>, apiSecret: string): string;
  export function stableImageId(parts: { repo: string; path: string; oid: string }): string;
  export type IngestImage = { publicId: string; load: () => Promise<{ bytes: Uint8Array; contentType: string }> };
  export type Ingest = (image: IngestImage) => Promise<{ publicId: string; uploaded: boolean }>;
  export function createIngest(config: CloudinaryConfig, deps?: { fetch?: typeof fetch; now?: () => number }): Ingest;
  ```

**Behaviour:**
- **`imageUrl` delivery:** Cloudinary URLs use `f_<format ?? 'auto'>,q_auto[,w_<width>]`. A fetch URL's source is passed through `encodeURIComponent`. Sanity URLs get `auto=format` (or `fm=<format>`) and `w=<width>`. A `remote` locator returns its URL unchanged.
- **`imageUrl` validation:** a `width` that isn't a positive integer throws a `RangeError`.
- **`signParams`:** sort the keys, join them as `k=v` with `&`, append the secret, and take the SHA-1 hex digest. That is Cloudinary's upload signature.
- **`stableImageId`** gives `` `github/${slug(repo)}/${slug(path without extension)}-${oid.slice(0, 12)}` ``. `slug` lowercases, turns each run of anything outside `[a-z0-9/_-]` into `-`, and trims `-` at the ends of each path segment.
- **`createIngest`:**
  1. An id it has already seen in this instance resolves `{ uploaded: false }` with no request.
  2. Otherwise it sends `HEAD https://res.cloudinary.com/<cloud>/image/upload/<publicId>`. A 200 means `uploaded: false` and `load` is never called.
  3. A 404 means it calls `load()`, then `POST https://api.cloudinary.com/v1_1/<cloud>/image/upload` as `multipart/form-data`. The fields are `file` (a Blob of the bytes and their content type), `public_id`, `overwrite=false`, `timestamp` (seconds), `api_key` and `signature` (signed over `overwrite`, `public_id` and `timestamp`).
  4. Any other HEAD status, or a non-2xx upload, rejects with `` `Cloudinary upload failed: ${status}` ``.
  5. Every request uses `AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS)`.

- [ ] **Step 1: Write the failing tests.**
  `ref.spec.ts`:
  ```ts
  const cld = (locator: ImageLocator): ImageRef => ({ id: 'x', alt: 'x', locator });
  it('builds an uploaded image URL', () => expect(imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'github/app/cover-0123456789ab' }), { width: 800 })).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_800/github/app/cover-0123456789ab'));
  it('omits the width when none is asked for', () => expect(imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'a' }))).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto/a'));
  it('uses the asked format', () => expect(imageUrl(cld({ kind: 'cloudinary', cloudName: 'demo', publicId: 'a' }), { format: 'webp' })).toContain('/f_webp,q_auto/'));
  it('builds a fetch URL with the source encoded', () => expect(imageUrl(cld({ kind: 'cloudinary-fetch', cloudName: 'demo', source: 'https://raw.githubusercontent.com/BrianLusina/app/abc/docs/a b.png' }), { width: 800 })).toBe('https://res.cloudinary.com/demo/image/fetch/f_auto,q_auto,w_800/https%3A%2F%2Fraw.githubusercontent.com%2FBrianLusina%2Fapp%2Fabc%2Fdocs%2Fa%20b.png'));
  it('sizes a Sanity image on its CDN', () => expect(imageUrl(cld({ kind: 'sanity', url: 'https://cdn.sanity.io/images/p/d/x-100x50.png' }), { width: 800 })).toBe('https://cdn.sanity.io/images/p/d/x-100x50.png?auto=format&w=800'));
  it('returns a remote URL unchanged', () => expect(imageUrl(cld({ kind: 'remote', url: 'https://x.dev/a.png' }), { width: 800 })).toBe('https://x.dev/a.png'));
  it.each([0, -1, 1.5])('refuses width %s', width => expect(() => imageUrl(cld({ kind: 'remote', url: 'u' }), { width })).toThrow(RangeError));
  ```
  `cloudinary.spec.ts`:
  ```ts
  it("signs as Cloudinary's documented example", () =>
    expect(signParams({ eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop', public_id: 'sample_image', timestamp: '1315060510' }, 'abcd')).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e'));
  it('derives a stable id from repo, path and blob', () => {
    expect(stableImageId({ repo: 'Private-App', path: 'docs/img/Cover Shot.png', oid: '0123456789abcdef0123' })).toBe('github/private-app/docs/img/cover-shot-0123456789ab');
    expect(stableImageId({ repo: 'a', path: 'x.png', oid: 'ffffffffffff0000' })).not.toBe(stableImageId({ repo: 'a', path: 'x.png', oid: 'eeeeeeeeeeee0000' }));
  });
  it('reads its config only when all three variables are set', () => { /* undefined for {}, and for any two of the three; the config for all three */ });
  it('does not load or upload an image Cloudinary already has', /* HEAD 200 -> load not called, one fetch call, { uploaded: false } */);
  it('uploads a missing image under its id, signed', /* HEAD 404 -> POST to https://api.cloudinary.com/v1_1/demo/image/upload whose form has public_id, overwrite=false, api_key, timestamp=String(now/1000), signature=signParams({ overwrite: 'false', public_id, timestamp }, secret) */);
  it('makes no request for an id it has already handled', /* a second call with the same id -> fetch called exactly as often as after the first */);
  it('rejects when the upload fails', /* HEAD 404, POST 500 -> rejects /Cloudinary upload failed: 500/ */);
  ```

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun install && bun run --filter @brianlusina/media test`
  Expected: FAIL, because the modules don't exist yet.

- [ ] **Step 3: Implement `ref.ts`, `cloudinary.ts` and the two entries.**

- [ ] **Step 4: Run them to verify they pass.**
  Run: `bun run --filter @brianlusina/media test && bun run --filter @brianlusina/media typecheck`
  Expected: PASS, with coverage ≥ 85%.

- [ ] **Step 5: Research the free plan.** Find out what Cloudinary does when the free plan's 25 monthly credits run out: whether delivery stops, uploads stop, or the account is blocked. Cite the source page and the date checked.

- [ ] **Step 6: Document it.** Add "Media" to `docs/ARCHITECTURE.md`, covering:
  - the locator kinds and when each is used;
  - stable ids;
  - the free-plan answer from step 5;
  - that Cloudinary's **Security → Restricted image types** must allow "Fetched URL" for public GitHub images (Brian's setting);
  - the three environment variables, server-only, on the `yggdrasil` project.

- [ ] **Step 7: Commit.**
  ```bash
  git add packages/media docs/ARCHITECTURE.md bun.lock
  git commit -m "feat(media): add ImageRef delivery URLs and Cloudinary ingest"
  ```

### Task 4: `UnifiedProject` and Markdown rendering

**Files:**
- Create: `packages/cms/src/projects/types.ts`, `packages/cms/src/projects/render.ts`, `packages/cms/src/projects/render.spec.ts`
- Modify: `packages/cms/package.json` (`markdown-it@^15.0.3`, `sanitize-html@^2.18.2`, `@brianlusina/media: workspace:*`, and devDeps `@types/markdown-it`, `@types/sanitize-html`), `packages/cms/projects.ts`, `packages/cms/index.ts` (type-only export of the model)

**Interfaces:**
- Consumes: `ImageRef` and `imageUrl` (Task 3); `PortfolioKind` and `PortfolioStatus` (Task 1).
- Produces (types also re-exported, type-only, from `@brianlusina/cms`):
  ```ts
  export type ProjectSource = 'github' | 'sanity';
  export type UnifiedProject = {
    id: string;              // 'github:<repo name>' | 'sanity:<_id>'
    source: ProjectSource;
    slug: string;
    title: string; tagline: string; summary: string;
    kind: PortfolioKind; status: PortfolioStatus;
    stack: string[]; year: number;
    lastReviewed: string;    // YYYY-MM-DD
    updatedAt: string;       // ISO 8601: the later of lastReviewed and the last push
    featured: boolean; order?: number; draft: boolean;
    links: { live?: string; docs?: string; repo?: string }; // repo: public GitHub repos only
    repo?: { stars: number; archived: boolean };            // public GitHub repos only
    cover?: ImageRef;
    bodyHtml: string;        // sanitised
  };
  export type ProjectList = { items: UnifiedProject[]; errors: Error[] };
  export interface ProjectAdapter { readonly source: ProjectSource; getProjects(options?: { preview?: boolean }): Promise<ProjectList> }
  // render.ts
  export type Resolver = { link(href: string): string | null; image(src: string): ImageRef | null }; // null: drop it
  export const BODY_IMAGE_WIDTH = 1200;
  export function collectImageSources(markdown: string): string[];
  export function renderMarkdown(markdown: string, resolve: Resolver): string;
  ```

**Approach:**
- **Markdown:** markdown-it with `{ html: true, linkify: true }`, plus a core rule that turns a blockquote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` into `<div class="markdown-alert markdown-alert-<type>"><p class="markdown-alert-title"><Type></p>…</div>`.
- **Sanitising:** sanitize-html, allowing:
  - its default tags plus `img`, `h1`–`h6`, `details` and `summary`;
  - the `class` attribute only on `div` and `p` (values `markdown-alert*`) and on `code` (`language-*`);
  - the schemes `http`, `https` and `mailto`.
- **Link and image rewriting** happens in `transformTags`, for markdown-rendered and raw-HTML elements alike:
  - **Links:** an `href` that is relative (not `#…`, not absolute) goes through `resolve.link`, and `null` turns the element into its text. Absolute links also go through `resolve.link`, so a source can refuse GitHub URLs.
  - **Images:** every `src` goes through `resolve.image`, and `null` drops the element. A kept image becomes `<img src="${imageUrl(ref, { width: BODY_IMAGE_WIDTH })}" alt loading="lazy" decoding="async">`, with `width` and `height` when known.
- **`collectImageSources`** runs the same pipeline with a resolver that records each `src`. The output is discarded.

- [ ] **Step 1: Write the failing tests** in `render.spec.ts`. The resolver is `{ link: href => `https://x.dev/${href}`, image: src => ({ id: src, alt: '', locator: { kind: 'remote', url: `https://img.dev/${src}` } }) }` unless a test says otherwise.
  ```ts
  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])('renders a %s alert as a callout', type => {
    const html = renderMarkdown(`> [!${type}]\n> Keep the token server-side.`, resolver);
    expect(html).toContain(`<div class="markdown-alert markdown-alert-${type.toLowerCase()}">`);
    expect(html).toContain(`<p class="markdown-alert-title">${type[0]}${type.slice(1).toLowerCase()}</p>`);
    expect(html).toContain('Keep the token server-side.');
  });
  it('renders tables', () => expect(renderMarkdown('|a|b|\n|-|-|\n|1|2|', resolver)).toContain('<table>'));
  it('leaves a mermaid block as code', () => expect(renderMarkdown('```mermaid\ngraph TD; A-->B\n```', resolver)).toContain('<pre><code class="language-mermaid">'));
  it('strips scripts, handlers and javascript: URLs', () => {
    const html = renderMarkdown('<script>alert(1)</script><a href="javascript:alert(1)" onclick="x">a</a><img src="x.png" onerror="y">', resolver);
    for (const bad of ['<script', 'onclick', 'onerror', 'javascript:']) expect(html).not.toContain(bad);
  });
  it('rewrites relative links and keeps anchors', () => {
    const html = renderMarkdown('[docs](docs/setup.md) [top](#top)', resolver);
    expect(html).toContain('href="https://x.dev/docs/setup.md"');
    expect(html).toContain('href="#top"');
  });
  it('turns a refused link into its text', () => {
    const html = renderMarkdown('[docs](docs/setup.md)', { ...resolver, link: () => null });
    expect(html).not.toContain('<a');
    expect(html).toContain('docs');
  });
  it('rewrites Markdown and raw HTML images', () => {
    const html = renderMarkdown('![a](img/a.png)\n\n<img src="img/b.png" alt="b">', resolver);
    expect(html).toContain('src="https://img.dev/img/a.png"');
    expect(html).toContain('src="https://img.dev/img/b.png"');
    expect(html).toContain('loading="lazy"');
  });
  it('drops a refused image', () => expect(renderMarkdown('![a](img/a.png)', { ...resolver, image: () => null })).not.toContain('<img'));
  it('collects image sources from Markdown and HTML', () => expect(collectImageSources('![a](img/a.png)\n\n<img src="img/b.png">')).toEqual(['img/a.png', 'img/b.png']));
  ```

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun install && bun run --filter @brianlusina/cms test -- render`
  Expected: FAIL, because `renderMarkdown` is not defined.

- [ ] **Step 3: Implement `types.ts` and `render.ts`,** and export them from `projects.ts`. Export the model types, type-only, from `index.ts`.

- [ ] **Step 4: Run the package's tests, including the CommonJS guard.**
  Run: `bun run --filter @brianlusina/cms test && bun run --filter @brianlusina/cms typecheck`
  Expected: PASS, including `markdown-it|sanitize-html|@brianlusina/media loads as CommonJS`.

- [ ] **Step 5: Commit.**
  ```bash
  git add packages/cms bun.lock
  git commit -m "feat(cms): add the UnifiedProject model and Markdown rendering"
  ```

### Task 5: GitHub project source

**Files:**
- Create: `packages/cms/src/projects/github/{query.ts,client.ts,map.ts,source.ts}` with `map.spec.ts` and `source.spec.ts`, plus `packages/cms/src/projects/__fixtures__/github/*.json`.
  - The fixtures are recorded GraphQL responses for:
    - a public repo with a valid file, a relative link and a relative image;
    - a private repo with a valid file, a cover, a body image, a relative link and an absolute `raw.githubusercontent.com` image;
    - a repo without the topic;
    - a repo with the topic and no file;
    - a repo with an invalid file;
    - a draft;
    - a two-page listing.
  - Record them by hand in the API's response shape. Never use real tokens or private content.
- Modify: `packages/cms/projects.ts`

**Interfaces:**
- Consumes: `parsePortfolioFile` (Task 1); `Ingest`, `stableImageId` and `ImageRef` (Task 3); `renderMarkdown`, `collectImageSources`, `UnifiedProject` and `ProjectAdapter` (Task 4).
- Produces:
  ```ts
  export const GITHUB_OWNER = 'BrianLusina';
  export const PORTFOLIO_TOPIC = 'portfolio';
  export function githubTokenFromEnv(env?: Record<string, string | undefined>): string | undefined; // GITHUB_PORTFOLIO_TOKEN
  export function createGithubProjectSource(deps: { token: string; fetch?: typeof fetch; cloudName?: string; ingest?: Ingest }): ProjectAdapter;
  ```

**The listing query:** `POST https://api.github.com/graphql`, with `Authorization: Bearer <token>` and `AbortSignal.timeout(10_000)`.
- It reads `viewer.repositories(first: 100, after: $cursor, ownerAffiliations: OWNER)`.
- Each repo gives `name url isPrivate isArchived stargazerCount pushedAt`, `defaultBranchRef { target { oid } }`, `repositoryTopics(first: 20) { nodes { topic { name } } }` and `portfolio: object(expression: "HEAD:.portfolio.md") { ... on Blob { text } }`.
- It follows `pageInfo` until `hasNextPage` is false.
- A top-level `errors` with no `data` rejects with `` `GitHub GraphQL error: ${errors[0].message}` ``.

**Private images:** one second query gets each image's blob `oid`. It uses aliases `r<i>: repository(owner: "BrianLusina", name: $n<i>) { o<j>: object(expression: $e<j>) { ... on Blob { oid } } }`, with values only in variables and the expression `<commit oid>:<path>`. Each image is ingested under `stableImageId({ repo, path, oid })`. Its `load` fetches `GET https://api.github.com/repos/BrianLusina/<repo>/git/blobs/<oid>` and base64-decodes the content. The content type comes from the extension.

**Mapping (`map.ts`):**
- `slug` is the repo name, lowercased. `id` is `github:<name>`.
- `updatedAt` is the later of `lastReviewed` (at `T00:00:00.000Z`) and `pushedAt`.
- Links in the body:
  - absolute and anchor links are kept, except that a private repo refuses any `github.com`, `raw.githubusercontent.com` or `githubusercontent.com` URL;
  - a relative path is normalised against the repo root, and `null` if it escapes the root;
  - a public repo's relative link becomes `https://github.com/BrianLusina/<name>/blob/<commit oid>/<path>`;
  - a private repo's relative link is `null`.
- Images, both in the body and `cover`:
  - a public repo's relative image is pinned to `https://raw.githubusercontent.com/BrianLusina/<name>/<commit oid>/<path>`, as `cloudinary-fetch` when `cloudName` is set and `remote` otherwise;
  - a private repo's relative image is its ingested `cloudinary` ref, or `null` when there's no `ingest` or the ingest failed;
  - an absolute image is `remote`, except in a private repo, which refuses GitHub hosts.
- The cover's `alt` is the project title.
- A public repo gets `links.repo = url` and `repo = { stars, archived }`. A private repo gets neither.

**Source rules:**
- A repo is listed only with the `portfolio` topic.
- A repo with the topic and no file is reported as `` `${name}: .portfolio.md not found` `` and left out.
- An invalid file is reported as `` `${name}: ${errors[0]}` `` and left out.
- `draft: true` is left out unless `preview`, and not reported.
- An image that fails to ingest is reported as `` `${name}: image ${path} not ingested: ${error.message}` ``. The project is kept without the image.

- [ ] **Step 1: Write the failing tests.** All of them use mocked `fetch` and `ingest`; none touch the network.
  - **`map.spec.ts`:**
    - "updatedAt is the later of lastReviewed and the last push", with both orders;
    - "normalises relative paths and refuses ones that leave the repo" (`./a/../b.md` → `b.md`; `../x.md` → `null`).
  - **`source.spec.ts`:**
    ```ts
    it('lists only repos with the portfolio topic', async () => expect((await list(fixture('listing'))).items.map(p => p.slug)).toEqual(['journal', 'private-app']));
    it('maps a public repo with its URL, stars and absolute links', async () => {
      const journal = byslug('journal');
      expect(journal.links.repo).toBe('https://github.com/BrianLusina/journal');
      expect(journal.repo).toEqual({ stars: 12, archived: false });
      expect(journal.bodyHtml).toContain(`href="https://github.com/BrianLusina/journal/blob/${COMMIT}/docs/setup.md"`);
      expect(journal.bodyHtml).toContain('https://res.cloudinary.com/demo/image/fetch/');
    });
    it("hides a private repo's URL, stars and GitHub links", async () => {
      const app = byslug('private-app');
      expect(app.links.repo).toBeUndefined();
      expect(app.repo).toBeUndefined();
      expect(app.bodyHtml).not.toMatch(/github\.com|githubusercontent\.com/);
    });
    it('ingests private images under their blob ids', async () => expect(ingest).toHaveBeenCalledWith(expect.objectContaining({ publicId: `github/private-app/docs/arch-${BLOB.slice(0, 12)}` })));
    it('drops private images when Cloudinary is not configured', /* no ingest -> no <img in bodyHtml, cover undefined */);
    it('keeps a project when one image fails to ingest, and reports it', /* ingest rejects once -> project listed, errors[0].message matches /private-app: image docs\/arch.png not ingested/ */);
    it('reports a repo with the topic but no file, and lists the rest', /* errors contain 'no-file: .portfolio.md not found' */);
    it('reports an invalid file, and lists the rest', /* errors contain /^broken: \/kind must be equal/ */);
    it('hides drafts unless previewing', /* draft absent by default, present with { preview: true } */);
    it('follows pagination', /* two fetch calls; the second sends variables.cursor = endCursor of page 1 */);
    it('rejects when GitHub answers with an error', /* { errors: [{ message: 'Bad credentials' }] } -> rejects 'GitHub GraphQL error: Bad credentials' */);
    it('sends the token only to api.github.com', /* every fetch URL starts with https://api.github.com/ and carries Authorization: Bearer <token> */);
    ```

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/cms test -- github`
  Expected: FAIL, because `createGithubProjectSource` is not defined.

- [ ] **Step 3: Implement `query.ts`, `client.ts`, `map.ts` and `source.ts`,** and export the Produces block from `projects.ts`.

- [ ] **Step 4: Run them to verify they pass.**
  Run: `bun run --filter @brianlusina/cms test && bun run --filter @brianlusina/cms typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add packages/cms
  git commit -m "feat(cms): add the GitHub project source"
  ```

### Task 6: Sanity project schema and source

**Files:**
- Create: `studio/schemaTypes/projectType.ts`, `packages/cms/src/projects/sanity/{projection.ts,map.ts,source.ts}` with `projection.spec.ts` and `source.spec.ts`, and `packages/cms/src/projects/__fixtures__/sanity/projects.json`
- Modify: `studio/schemaTypes/index.ts` (register it), `studio/schema.json` (regenerated), `packages/cms/projects.ts`

**Interfaces:**
- Consumes: `querySanity` and `isSanityConfigured` (`src/sanity/client.ts`); `toMarkdown` (`src/sanity/markdown.ts`); `projectedFields` (`src/sanity/projection.ts`); `validatePortfolioFrontmatter` (Task 1); `renderMarkdown` (Task 4).
- Produces: `export const sanityProjectSource: ProjectAdapter`.

**Studio type `project`:**
- **Fields:**
  - `title`
  - `slug` (`source: 'title'`)
  - `tagline`
  - `summary` (text)
  - `kind` (string, `options.list` = the five kinds)
  - `status` (the four statuses)
  - `stack` (array of strings, `min(1)`)
  - `year` (number, integer, 1990–2100)
  - `lastReviewed` (date)
  - `featured` (boolean, `initialValue: false`)
  - `order` (number, integer)
  - `links` (object `{ live: url, docs: url }`, https only)
  - `cover` (image, `hotspot`, with an `alt` string)
  - `body` (the same block, image and code members as `blogPostType`)
- **Required:** every field the schema requires.
- **Preview:** `title`, with `tagline` as subtitle.

**Projection:** `_id`, `title`, `"slug": slug.current`, `tagline`, `summary`, `kind`, `status`, `stack`, `year`, `lastReviewed`, `featured`, `order`, `links`, `cover{ alt, "url": asset->url, "dimensions": asset->metadata.dimensions{ width, height } }`, and the body with resolved image URLs, as `POST_PROJECTION` does.

**Mapping:**
- `id` is `sanity:<_id>`.
- `updatedAt` is `lastReviewed` at midnight UTC.
- `draft` is `false`.
- `cover` is a `sanity` locator with its dimensions; `alt` falls back to the title.
- `bodyHtml` is `renderMarkdown(toMarkdown(body), …)`. Links pass unchanged, relative ones become text, and images become `sanity` refs.
- A document whose fields fail `validatePortfolioFrontmatter` (the `title`…`draft` fields except `cover`, with `undefined` fields omitted) is left out and reported as `` `sanity:${_id}: ${errors[0]}` ``.
- The query is `*[_type == "project" && defined(slug.current)]`, `published` perspective; `preview` is ignored (ruling 9).

- [ ] **Step 1: Write the failing tests.**
  - **`projection.spec.ts`** mirrors the posts one: "every field the project projection reads exists on the Studio type", using `projectedFields(PROJECT_PROJECTION)` against `project` in `studio/schema.json`.
  - **`source.spec.ts`** (mocked `fetch`):
    - "maps a project with its cover and body", with `id: 'sanity:p1'`, `cover.locator.kind: 'sanity'`, `cover.width: 1600` and a `bodyHtml` heading;
    - "reports an invalid document and lists the rest", where the error matches `/^sanity:p2: \/kind must be equal/`;
    - "rejects when Sanity fails", rejecting `Sanity query failed: 500`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/cms test -- projects/sanity`
  Expected: FAIL. The projection test fails because `project` isn't in `schema.json`, and the source isn't defined.

- [ ] **Step 3: Write `projectType.ts`, register it, and regenerate the schema.**
  Run: `cd studio && bun install --frozen-lockfile && bun run schema:extract`
  Expected: `studio/schema.json` gains a `project` document type. CI's "Build Sanity Studio" check compares it.

- [ ] **Step 4: Implement the projection, mapping and source,** and export `sanityProjectSource` from `projects.ts`.

- [ ] **Step 5: Run them to verify they pass.**
  Run: `bun run --filter @brianlusina/cms test && bun run --filter @brianlusina/cms typecheck`
  Expected: PASS.

- [ ] **Step 6: Commit.**
  ```bash
  git add studio packages/cms
  git commit -m "feat(cms): add the Sanity project type and source"
  ```

### Task 7: Merge, dedupe and sort

**Files:**
- Create: `packages/cms/src/projects/aggregate.ts`, `packages/cms/src/projects/aggregate.spec.ts`, `packages/cms/projects.spec.ts`
- Modify: `packages/cms/projects.ts`

**Interfaces:**
- Consumes: the `ProjectAdapter`s from Tasks 5 and 6; `cloudinaryFromEnv` and `createIngest` (Task 3); `githubTokenFromEnv` (Task 5).
- Produces:
  ```ts
  export function sortProjects(projects: UnifiedProject[]): UnifiedProject[];
  export function loadProjects(adapters: ProjectAdapter[], options?: { preview?: boolean }): Promise<ProjectList>;
  export function projectSourcesFromEnv(env?: Record<string, string | undefined>): ProjectAdapter[]; // GitHub when its token is set (with ingest when Cloudinary is), Sanity when configured, in that order
  ```

**Rules:**
- **Sort order:**
  1. `featured` first;
  2. then projects with `order`, ascending, before those without;
  3. then `updatedAt`, newest first;
  4. then `title`, A–Z.
- **Slug clashes:** the adapter earlier in the list wins. The other is reported as `` `Duplicate project slug "${slug}": ${loser.id} left out` ``.
- **Failures:**
  - a rejecting adapter's error is added to `errors`;
  - `loadProjects` rejects only when every adapter rejected, with the first error;
  - no adapters at all gives `{ items: [], errors: [] }`.

- [ ] **Step 1: Write the failing tests.**
  - **`aggregate.spec.ts`:**
    - "puts featured first, then by order, then newest, then by title", with six projects covering each rule;
    - "keeps the first project for a slug and reports the other", using GitHub `Foo` and Sanity `foo`;
    - "leaves out a failing source and reports it";
    - "rejects when every source fails";
    - "builds GitHub with ingest, then Sanity, from the environment", which checks the adapters' `source` order for the three environment cases.
  - **`projects.spec.ts`:** "the blog's server entry never loads project code". It reads `server.ts` and `index.ts` as text and expects no `src/projects/` import except `index.ts`'s `export type`.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/cms test -- aggregate projects.spec`
  Expected: FAIL, because `sortProjects` is not defined.

- [ ] **Step 3: Implement,** and export from `projects.ts`.

- [ ] **Step 4: Run every test in the package and in the blog.**
  Run: `bun run --filter @brianlusina/cms test && bun run --filter blog test && bun run typecheck`
  Expected: PASS, and the blog is untouched.

- [ ] **Step 5: Commit.**
  ```bash
  git add packages/cms
  git commit -m "feat(cms): merge and sort projects from every source"
  ```

### Task 8: Revalidate handler

**Files:**
- Create: `packages/server/src/revalidate/revalidate.ts`, `packages/server/src/revalidate/revalidate.spec.ts`
- Modify: `packages/server/src/forms/handler.ts` (`FormRequest` gains `authorization?: string`), `packages/server/src/adapters/vercel.ts` and `fetch.ts` (both pass the `Authorization` header), `packages/server/src/adapters/adapters.spec.ts`, `packages/server/index.ts`

**Interfaces:**
- Produces:
  ```ts
  export const CACHE_TAGS = { posts: 'posts', projects: 'projects' } as const;
  export type RevalidatePayload =
    | { source: 'sanity' | 'contentful'; type: string; slug?: string | null }
    | { source: 'github'; repo: string };
  export function cacheTagsFor(payload: RevalidatePayload): string[];
  export function createRevalidateHandler(options: { secret: string | undefined; invalidate: (tags: string[]) => Promise<void> }): (request: FormRequest) => Promise<FormResponse>;
  ```

**Mapping:**
| Payload | Tags |
|---|---|
| `sanity` with `type` `blogPost`, `author` or `tag` | `['posts']` |
| `contentful` with `type` `blogPost` | `['posts']` |
| `sanity` with `type` `project` | `['projects']` |
| `github` (any `repo`) | `['projects']` |
| any other `type` | `[]` |

**The payload schema (Zod):**
- `type`: 1–100 characters.
- `slug`: optional or `null` (an `author` has no slug, so the webhook projection sends `null`), ≤ 200 characters.
- `repo`: `^[A-Za-z0-9._-]{1,100}$`.

**Responses:** every one carries `Cache-Control: private, no-store`.
- Method other than `POST` → 405 with `Allow: POST`.
- Secret unset or empty → 503 `{ error: 'Revalidation is not configured' }`.
- `Authorization` not exactly `Bearer <secret>` → 401 `{ error: 'Unauthorized' }`. The secret is compared in constant time, with `timingSafeEqual` over SHA-256 digests.
- Invalid payload → 400 `{ error: 'Invalid payload' }`.
- `invalidate` rejects → 502 `{ error: 'Unable to revalidate' }`, and `console.error` with the tags.
- Success → 200 `{ revalidated: tags }`, calling `invalidate` only when `tags` is non-empty. `console.info('Revalidated', source, tags)`.

- [ ] **Step 1: Write the failing tests.**
  - **`revalidate.spec.ts`:**
    - `it.each` over the mapping table for `cacheTagsFor`;
    - "refuses methods other than POST";
    - "is closed when no secret is configured", for both `undefined` and `''`, with `invalidate` not called;
    - "rejects a missing or wrong secret", covering no header, `Bearer wrong`, a longer wrong secret and `Basic <secret>`, each 401 with `invalidate` not called;
    - "rejects an unknown payload", covering `{}`, `{ source: 'notion' }`, `{ source: 'github', repo: '../x' }` and a non-object, each 400;
    - "invalidates the tags for a valid payload", where a Sanity `blogPost` gives 200 `{ revalidated: ['posts'] }` and `invalidate` is called with `['posts']`;
    - "answers an unknown document type without invalidating", 200 `{ revalidated: [] }`;
    - "reports a failed invalidation", 502;
    - "is never cached", where every response above has `Cache-Control: private, no-store`.
  - **`adapters.spec.ts`:** "passes the Authorization header through both adapters".

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter @brianlusina/server test -- revalidate adapters`
  Expected: FAIL, because `createRevalidateHandler` is not defined and the adapters drop the header.

- [ ] **Step 3: Implement,** and export the Produces block from `packages/server/index.ts`.

- [ ] **Step 4: Run them to verify they pass.**
  Run: `bun run --filter @brianlusina/server test && bun run --filter @brianlusina/server typecheck`
  Expected: PASS.

- [ ] **Step 5: Commit.**
  ```bash
  git add packages/server
  git commit -m "feat(server): add the revalidate handler"
  ```

### Task 9: Mount revalidation, tag responses, document

**Files:**
- Create: `apps/sites/src/pages/home/api/revalidate.ts`, `apps/sites/src/pages/home/api/_revalidate.spec.ts`, `apps/blog/api/revalidate.ts`, `apps/blog/api/_forms/revalidate.spec.ts`, `e2e/sites/revalidate.spec.ts`, `e2e/blog/revalidate.spec.ts`
- Modify: `apps/sites/src/middleware.ts` and `middleware.spec.ts`, `apps/sites/src/env.d.ts` (`locals.cacheTags?: string[]`), `apps/sites/package.json` and `apps/blog/package.json` (`@vercel/functions@^3.12.2`), `apps/blog/api/_routes.ts` and `_routes.spec.ts`, every route that sets `POSTS_CACHE_CONTROL` (the posts, `[slug]` and search-index routes of the three sources), `docs/ARCHITECTURE.md`

**Interfaces:**
- Consumes: `createRevalidateHandler`, `toFetchHandler`, `toVercelHandler` and `CACHE_TAGS` (Task 8).
- Produces:
  - `export const CACHE_TAG_HEADER = 'Vercel-Cache-Tag'` in `apps/sites/src/middleware.ts`;
  - `export function setPostsCache(response: VercelResponse): void` in `apps/blog/api/_routes.ts`, which sets `Cache-Control: POSTS_CACHE_CONTROL` and `Vercel-Cache-Tag: posts`;
  - the routes `POST brianlusina.com/api/revalidate` (the sites project) and `POST blog.brianlusina.com/api/revalidate` (the blog project), plus their staging hosts.

**Behaviour:**
- **The sites middleware:** a response that gets `EDGE_CACHE` also gets `Vercel-Cache-Tag: <locals.cacheTags joined by ','>` when the page set any. No other response gets the header. P10 and P11 pages set `Astro.locals.cacheTags`.
- **Both routes** pass `invalidate: tags => invalidateByTag(tags)`, imported from `@vercel/functions`.

- [ ] **Step 1: Write the failing tests.**
  - **`middleware.spec.ts`:**
    - "tags a cacheable page with the page's cache tags": a production page that sets `locals.cacheTags = ['projects', 'posts']` gets `Vercel-Cache-Tag: projects,posts`;
    - "sends no cache tags on an uncached page": the same page on staging has no header.
  - **`_revalidate.spec.ts` (sites)** and **`_forms/revalidate.spec.ts` (blog):** each mocks `@vercel/functions` with `vi.mock` and covers:
    - "invalidates with the right secret": `REVALIDATE_SECRET=s`, a `POST` with `Authorization: Bearer s` and `{ source: 'sanity', type: 'blogPost' }`, gives 200, and `invalidateByTag` is called with `['posts']`;
    - "rejects without it": 401.
  - **`_routes.spec.ts`:** "tags posts responses for revalidation", where `setPostsCache` sets both headers. Each source's existing posts-route spec also asserts `Vercel-Cache-Tag: posts` on a 200.
  - **E2E**, in `e2e/sites/revalidate.spec.ts` and `e2e/blog/revalidate.spec.ts`: "refuses revalidation without the secret". A `POST /api/revalidate` without `Authorization` answers 401 or 503 (503 where the deployment has no secret) with `Cache-Control: private, no-store`. Use the existing fixtures, so the bypass header goes only to the deployment's origin.

- [ ] **Step 2: Run them to verify they fail.**
  Run: `bun run --filter sites test && bun run --filter blog test`
  Expected: FAIL, because the routes don't exist and no cache-tag header is set.

- [ ] **Step 3: Implement.**
  - **Both routes:** create them as above.
  - **The sites middleware:** add the cache-tag header.
  - **The blog's routes:** replace each `response.setHeader('Cache-Control', POSTS_CACHE_CONTROL)` with `setPostsCache(response)`. The `partial` path that skips caching stays as it is.
  - **`@vercel/functions`:** add it to both apps. In the blog, check it loads under the functions' CommonJS build with `bun run typecheck:api`.

- [ ] **Step 4: Run every check.**
  Run: `bun run test && bun run typecheck && bun run lint && bunx tsc -p e2e/tsconfig.json --noEmit`
  Expected: PASS.

- [ ] **Step 5: Run the local E2E.**
  - Start the dev server from `apps/sites`: `SITES_FEATURES=analytics=on bunx astro dev --host 127.0.0.1 --port 4321`.
  - Run: `env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy PW_CHROMIUM_PATH=/opt/pw-browsers/chromium E2E_BASE_URL=http://127.0.0.1:4321 bunx playwright test --project home --project folio --trace off`
  - Stop the server with `pkill -f astro.mjs`.
  - Expected: all pass, including the new revalidate test with 503, since no secret is set locally.

- [ ] **Step 6: Document.** Add a "Freshness" section to `docs/ARCHITECTURE.md`, and update the known-gaps row "A Sanity edit shows after up to about 6 minutes…" to point at it. The section covers:
  - **The tags:** `posts`, `projects`, the rule that only cacheable responses carry them, and that P10 adds more (`profile`, `experience`, `site-settings`).
  - **The two endpoints,** and why there are two: tags are scoped to one Vercel project.
  - **The Sanity webhooks,** one per project and environment:
    - filter `_type in ["blogPost", "author", "tag", "project"]`;
    - projection `{ "source": "sanity", "type": _type, "slug": slug.current }`;
    - HTTP header `Authorization: Bearer <REVALIDATE_SECRET of that project>`;
    - trigger on create, update and delete.
  - **The Contentful webhooks,** one per project and environment: `Entry.publish` and `unpublish`, custom payload `{ "source": "contentful", "type": "{ /payload/sys/contentType/sys/id }" }`, and the same header.
  - **GitHub:** the portfolio workflow calls the sites endpoint only.
  - **Notion:** relies on cache expiry.
  - **Locally or in Docker,** `invalidateByTag` does nothing.
  - **The environment variables table,** with server-only rows:
    - `REVALIDATE_SECRET` on both projects, a different value per environment;
    - `GITHUB_PORTFOLIO_TOKEN` (fine-grained, read-only Metadata + Contents, limited to the portfolio repos) on `yggdrasil`;
    - `CLOUDINARY_*` on `yggdrasil`.

- [ ] **Step 7: Commit, then open PR B.**
  ```bash
  git add apps e2e docs bun.lock
  git commit -m "feat(sites): revalidate cached responses by tag from CMS webhooks"
  ```

- [ ] **Step 8: Manual acceptance on staging (#938), recorded in the PR.** This needs Brian's staging webhook and `REVALIDATE_SECRET`.
  1. Edit a Sanity post.
  2. Within 60 s, fetch `https://staging.blog.brianlusina.com/api/sanity/posts/<slug>` twice. The second answer shows the edit. Under stale-while-revalidate the first answer may still be the old one.
  3. Record the times and the webhook delivery log.

  The sites have no content pages until P10, so their endpoint is checked only by its 401 and by the webhook delivery status.
