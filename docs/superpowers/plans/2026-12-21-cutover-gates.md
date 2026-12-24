# Cutover Gates (P12) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every gate that #930 (DNS cutover) waits on: bundle guard, PII guard, axe on every `apps/sites` page, Lighthouse budgets per site, scheduled smoke on every production domain, and Sentry with `site` and `environment` tags in `apps/sites`. Issue #941.

**Architecture:**
- A new package, `@brianlusina/guards`, holds two text scanners: forbidden strings for build output, and PII for page text. Each is a pure function, so the résumé PDF (#942) can reuse the PII scanner.
- A `Guards` workflow builds both apps and scans their output.
- The PII scan of pages and API responses runs as Playwright specs against each preview, in the existing `deployment_status` run.
- Lighthouse CI runs in its own workflow on yggdrasil previews, once per site.
- Sentry comes in through `@sentry/astro`. The server resolves the site, and the `<html>` element carries `site` and `environment`, so client events get the same tags.

**Tech Stack:** bun workspaces, Vitest 3, Playwright 1.65 with `@axe-core/playwright` 4.14, `@lhci/cli` 0.18.0, `@sentry/astro` 11.29.0, Astro 7 on `@astrojs/vercel`.

**Spec:** `docs/superpowers/specs/2026-11-10-sites-design.md` (§5.4 PII guard, §7 gates, §8 operations, §9 Brian's work). Roadmap row P12 in `docs/superpowers/plans/2026-11-12-sites-roadmap.md`.

## Global Constraints

- Lighthouse: LCP < 2.5 s, CLS < 0.1. "Total JS and CSS budgets set from the first green run."
- Bundle guard: "fail on `ghp_`, `github_pat_`, private keys, or placeholder strings (`example.com`, Lorem ipsum) in any build output". See Decision 1 for how "any" is scoped.
- PII guard: "fails on phone-number patterns, postal-address patterns, and any string in a CI-secret denylist". It runs "over the HTML of every page and every public API response".
- PII tests use synthetic fixtures only. No real phone number, address or denylist value appears in the repo, a commit, a log line or a test name.
- When a match is reported, the message names the rule and the path, never the matched text (a denylist hit would otherwise print the secret into CI logs).
- Accessibility: zero axe violations (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) on every `apps/sites` page, in light and dark.
- Sentry: "one Sentry project per app". Every event is tagged `site` (from the resolved site) and `environment`. Web Vitals come from browser tracing. `sendDefaultPii: false`, and no session replay.
- Nothing secret uses a `PUBLIC_` prefix. A Sentry DSN is public by design, so `PUBLIC_SENTRY_DSN` is allowed.
- Bypass secrets go only to the deployment's own origin, never in a header that reaches third-party hosts.
- Unit coverage is ≥ 85% lines per package and app.
- Commits use lower-case subjects, with headers of 100 characters or fewer.

## Decisions for Brian's review

These go beyond the spec or refine it. Each one is cheap to reverse before Task 1 runs.

1. **Bundle guard scope.** The server function output (`apps/sites/.vercel/output/functions/**`) already contains:
   - `example.com` in comments from `sharp` and `url-join`;
   - `-----(BEGIN|END) PRIVATE KEY-----` in `@notionhq/client` (a regex, not a key).

   So:
   - **Secret rules** (`ghp_` and `github_pat_` tokens, PEM private-key blocks) scan **every** output file.
   - **Placeholder rules** (`example.com`, Lorem ipsum) scan only what visitors download: the blog's `dist/` and the sites' `.vercel/output/static/`.

   Placeholders in rendered `apps/sites` pages are caught by the page scan (Task 3), which reads what visitors actually see. Blog articles are left out of the placeholder check: technical posts can mention `example.com` on purpose, and the spec asks for build output only.

   The token rules match a whole token, not just the prefix:
   - `ghp_[A-Za-z0-9]{36}`;
   - `github_pat_[A-Za-z0-9_]{82}`;
   - for private keys, `-----BEGIN [A-Z ]*PRIVATE KEY-----` followed by base64.

   A rule that matched the bare `ghp_` prefix would also fire on any code that checks for that prefix.
2. **Scheduled smoke for home and folio is off until the cutover.** brianlusina.com serves the old site until #930. The two new matrix entries run only while the repository variable `SMOKE_SITES_LIVE` is `true`, and the #930 runbook gains the step that sets it.
3. **Lighthouse gets through Deployment Protection with Vercel's bypass cookie, not a header.** Lighthouse applies extra headers to every request the page makes. Instead, a puppeteer script visits the deployment once with:
   - `?x-vercel-protection-bypass=…&x-vercel-set-bypass-cookie=true`, which sets a cookie on that origin only;
   - the `site` cookie.

   Lighthouse then runs with `disableStorageReset: true`. Reports go to the filesystem and are uploaded as a workflow artifact. Nothing goes to LHCI's temporary public storage.
4. **Lighthouse checks the main page of each site, with Lighthouse's default mobile emulation.** It runs 3 times per URL and asserts on the median, because one run on a preview is too noisy to block a merge. Each site's `/` is the heaviest page; detail pages share the folio layout. Mobile is the stricter reading of the LCP budget. If it proves flaky on previews, the fallback is the desktop preset, which is your call.
5. **The blog's Sentry `site` tag rides with #838**, which rewrites the blog's Sentry v6 code. Tagging the v6 init now means editing code #838 replaces. P12 adds Sentry to `apps/sites` only, as #941 scopes it.
6. **Sentry loads eagerly in `apps/sites`.** `@sentry/astro` injects its client on every page. The first green Lighthouse run sets the JS budget with Sentry included, so the budget does not hide its cost. LCP and CLS observers use `buffered: true`, so lazy loading would also work, if the cost turns out too high.
7. **The privacy page discloses Sentry.** Copy: "Errors and page-speed measurements are sent to Sentry, so I can find and fix problems. They carry no cookies and nothing that identifies you." Please check the wording.
8. **The PII page scan reads rendered text** (`innerText` of `body`), not raw HTML. Attribute values such as `datetime="2026-12-21T…"` and asset hashes would otherwise match the number patterns. Raw HTML is still scanned for denylist strings, which must not appear anywhere.

## Review Focus

1. **Phone-pattern false positives in the blog's articles.** Articles carry code, version numbers, dates, ISBNs and long IDs. The phone pattern must require phone shape: either a `+` country code and 9–13 digits in groups, or a leading `0` and 9–10 digits in groups of 2–4 separated by spaces or dashes. A plain digit run does not count. Task 1 pins these cases: `2026-12-21`, `v1.65.0`, `1234567890123` and `10:30–12:45` must not match.
2. **A preview without the `PII_DENYLIST` secret.** In CI, an empty denylist fails the PII spec. Otherwise the gate would pass vacuously. Locally, the pattern checks still run. Task 3 pins this.
3. **A sitemap that lists production URLs while the test runs on a preview.** The scan takes each URL's pathname and requests it against `baseURL`, with the `site` cookie. Fetching the production URL would scan the wrong deployment. Task 3 pins this.
4. **Bundle guard on a missing build directory.** A typo'd or empty path must fail, not pass with "0 files scanned". Task 2 pins this.
5. **A Sentry event from a request the middleware 404s or redirects.** The tag still has to be set. It is set before the switch on `resolution.kind`, from the resolved site, or `none` when no site resolved. Task 6 pins this.

## Brian's work (out of repo; not attempted by this plan)

- Create the Sentry project for `apps/sites`. On yggdrasil, set:
  - `PUBLIC_SENTRY_DSN` (Production and Preview);
  - `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT`, for source maps.
- Set up the Sentry uptime monitor on `https://brianlusina.com` once #930 points the domain at yggdrasil.
- Add the repository secret `PII_DENYLIST`: one exact string per line.
- Add the repository variable `SMOKE_SITES_LIVE=true` at cutover (Decision 2).
- In branch protection, make these required checks (GitHub lists a check by its job name; the environment in brackets is Vercel's, with an en dash):
  - `Bundle Guard` (guards.yml);
  - `home (Preview – yggdrasil)` and `folio (Preview – yggdrasil)` (lighthouse.yml);
  - `e2e (Preview – yggdrasil)` and the journal's e2e run (e2e.yml): `e2e (Preview – journal)`, or `e2e (Preview)` if Vercel still names the journal's environment bare. Pick the exact names from a PR's checks after the first deployments.
- Approve the deliberate-violation PR in Task 7, which proves each gate catches what it should.

---

### Task 1: `@brianlusina/guards` with the PII scanner

**Files:**
- Create: `packages/guards/package.json`, `packages/guards/tsconfig.json`, `packages/guards/vitest.config.ts`, `packages/guards/eslint.config.js`. Copy them from `packages/flags` and change the name and description.
- Create: `packages/guards/index.ts`, `packages/guards/src/pii.ts`, `packages/guards/src/pii.spec.ts`.

**Interfaces:**
- Produces:
  - `type Finding = { rule: string; index: number }`;
  - `findPii(text: string, denylist: readonly string[]): Finding[]`.
  - Rule names: `phone`, `postal-address`, `denylist`.
  - `index` is the offset of the match. Callers report the rule and the place, never the text.
- Produces: `parseDenylist(value: string | undefined): string[]`. It splits on newlines, trims each line and drops empty lines.

- [ ] **Step 1: Write the failing tests** in `pii.spec.ts`. All values are synthetic.

```ts
describe('findPii', () => {
  it.each(['+254 700 000 000', '+1 (555) 010-0199', '+44 20 7946 0958', '0700 000 000', '020-7946-0958'])(
    'finds the phone number %s', number => {
      expect(findPii(`Call ${number} today`, []).map(f => f.rule)).toEqual(['phone']);
    });

  it.each(['2026-12-21', 'v1.65.0', '1234567890123', '10:30–12:45', 'ISBN 978-0-306-40615-7', 'id 0xdeadbeef'])(
    'leaves %s alone', text => {
      expect(findPii(text, [])).toEqual([]);
    });

  it.each(['P.O. Box 12345', 'PO Box 4021-00100', '221B Baker Street', '742 Evergreen Terrace', '10 Downing St'])(
    'finds the postal address %s', address => {
      expect(findPii(`Write to ${address}`, []).map(f => f.rule)).toEqual(['postal-address']);
    });

  it('finds a denylisted string, case-insensitively, wherever it is', () => {
    expect(findPii('xx SYNTHETIC-SECRET-NAME yy', ['synthetic-secret-name'])).toEqual([{ rule: 'denylist', index: 3 }]);
  });

  it('ignores blank denylist entries', () => {
    expect(findPii('anything', ['', '   '])).toEqual([]);
  });
});

describe('parseDenylist', () => {
  it('reads one entry per line, trimmed, without blanks', () => {
    expect(parseDenylist(' alpha \n\nbeta\r\n')).toEqual(['alpha', 'beta']);
  });
  it('is empty when unset', () => expect(parseDenylist(undefined)).toEqual([]));
});
```

- [ ] **Step 2: Run `(cd packages/guards && bun run test)`.** Expected: FAIL, because `findPii` is not defined.
- [ ] **Step 3: Implement `findPii` and `parseDenylist` in `src/pii.ts`, and export both from `index.ts`.** For the phone patterns, see Review Focus 1. For postal addresses:
  - `P\.?\s?O\.?\s+Box\s+\d+(-\d{5})?`, case-insensitive;
  - `\b\d{1,5}[A-Z]?\s+(?:[A-Z][a-z]+\s+){1,3}(?:Street|St|Road|Rd|Avenue|Ave|Lane|Ln|Drive|Dr|Terrace|Close|Crescent|Way)\b`.
- [ ] **Step 4: Run `(cd packages/guards && bun run test:coverage)`.** Expected: PASS, with lines ≥ 85%.
- [ ] **Step 5: Run `bun install`** so the lockfile has the new workspace, then run the root `bun run typecheck` and `bun run lint`. Expected: exit 0.
- [ ] **Step 6: Commit** `feat(guards): add a pii scanner for page text and documents`.

### Task 2: Bundle guard and the `Guards` workflow

**Files:**
- Create: `packages/guards/src/forbidden.ts`, `packages/guards/src/forbidden.spec.ts`, `packages/guards/src/scan-build.ts`, `packages/guards/src/scan-build.spec.ts`.
- Modify: `packages/guards/index.ts`, `packages/guards/package.json` (script `scan:build`), and the root `package.json` (`"check:bundle": "bun packages/guards/src/scan-build.ts"`).
- Create: `.github/workflows/guards.yml`.
- Modify: `docs/ARCHITECTURE.md` (a "Gates" subsection with one bullet per gate. Each later task adds its own bullet there).

**Interfaces:**
- Consumes: `Finding` from Task 1.
- Produces:
  - `SECRET_RULES` and `PLACEHOLDER_RULES`, each `readonly { rule: string; pattern: RegExp }[]`;
  - `findForbidden(text: string, rules: typeof SECRET_RULES): Finding[]`.
- Produces: `scanBuild(targets: readonly { dir: string; rules: 'secrets' | 'all' }[]): Promise<{ file: string; rule: string }[]>`. It throws `Error('No build output in <dir>')` when a directory is missing or has no files.
- The CLI scans these targets and exits 1 on any finding, printing `file: rule` lines:
  - `apps/blog/dist` (all rules);
  - `apps/sites/.vercel/output/static` (all rules);
  - `apps/sites/.vercel/output/functions` (secrets only).

- [ ] **Step 1: Write the failing tests.**
  - `forbidden.spec.ts`. Build each token from parts in the test, such as `'ghp_' + 'a'.repeat(36)`, so the source never holds a token-shaped string:
    - finds a 36-character `ghp_` token;
    - finds an 82-character `github_pat_` token;
    - finds a PEM block: `-----BEGIN RSA PRIVATE KEY-----\nMIIB…`;
    - does **not** match the regex text `/-----(BEGIN|END) PRIVATE KEY-----/`;
    - does **not** match a bare `'ghp_'` prefix check such as `token.startsWith('ghp_')`;
    - finds `https://example.com/x` and `Lorem ipsum dolor` (case-insensitive) with `PLACEHOLDER_RULES`.
  - `scan-build.spec.ts`, using temporary directories (`fs.mkdtemp`):
    - reports `{ file, rule }` for a placeholder under an `all` target;
    - ignores the same placeholder under a `secrets` target;
    - throws `No build output in <dir>` for a missing directory, and for an empty one;
    - returns `[]` for clean output.
- [ ] **Step 2: Run `(cd packages/guards && bun run test)`.** Expected: FAIL, because the modules don't exist.
- [ ] **Step 3: Implement `forbidden.ts`, `scan-build.ts` and the CLI entry** (`if (import.meta.main)`). Scan text files only: skip a file when its first 8 KB contain a NUL byte.
- [ ] **Step 4: Run `(cd packages/guards && bun run test:coverage)`.** Expected: PASS, with lines ≥ 85%.
- [ ] **Step 5: Run `bun run build && bun run build:sites && bun run check:bundle` locally.** Expected: exit 0. If a real finding appears, stop and report it. Do not widen the rules or add exclusions without a ledgered ruling.
- [ ] **Step 6: Write `.github/workflows/guards.yml`.**
  - It runs `on: push` (every branch), in a job named `bundle`.
  - It uses the same setup steps as `build_app.yml`.
  - It runs `bun run build` with the same `VITE_*` secrets, so the blog bundle is the one that ships, then `bun run build:sites`, then `bun run check:bundle`.
- [ ] **Step 7: Commit** `feat(guards): fail the build on secrets or placeholders in build output`.

### Task 3: PII and placeholder scan of every page and public API response

**Files:**
- Create: `e2e/lib/pages.ts` and `e2e/lib/pages.spec.ts` (the `lib` project runs these as unit tests).
- Create: `e2e/sites/pii.spec.ts` (runs in the home and folio projects) and `e2e/blog/pii.spec.ts`.
- Modify: `e2e/tsconfig.json` if it needs the `@brianlusina/guards` path. Modify `.github/workflows/e2e.yml` so the full-suite step gets `PII_DENYLIST: ${{ secrets.PII_DENYLIST }}`.

**Interfaces:**
- Consumes:
  - `findPii` and `parseDenylist` (Task 1);
  - `findForbidden` and `PLACEHOLDER_RULES` (Task 2);
  - `bypassHeadersFor` (`e2e/lib/env.ts`);
  - `test` and `isPreview` (`e2e/sites/fixtures.ts`);
  - `STATIC_ROUTES` (`e2e/blog/routes.data.ts`) and `e2e/baseline/blog-articles.json`.
- Produces:
  - `sitemapPaths(xml: string): string[]` returns the pathname of each `<loc>`, de-duplicated and in order;
  - `requireDenylist(env: NodeJS.ProcessEnv): string[]` throws `Error('PII_DENYLIST is empty: set the repository secret')` when `env.CI` is set and the denylist is empty.

- [ ] **Step 1: Write the failing tests** in `e2e/lib/pages.spec.ts`:
  - `sitemapPaths` turns `<loc>https://brianlusina.com/contact</loc>` into `/contact`, de-duplicates entries, and ignores everything else in the document;
  - `requireDenylist({ CI: 'true' })` throws the error above;
  - `requireDenylist({})` returns `[]`;
  - `requireDenylist({ PII_DENYLIST: 'a\nb' })` returns `['a', 'b']`.
- [ ] **Step 2: Run `bunx playwright test --project=lib e2e/lib/pages.spec.ts`.** Expected: FAIL.
- [ ] **Step 3: Implement `e2e/lib/pages.ts`.** Then run the same command. Expected: PASS.
- [ ] **Step 4: Write `e2e/sites/pii.spec.ts`.**
  - It gets the paths from `/sitemap.xml`, requested against `baseURL` with the bypass headers and `cookie: site=<site>`. It adds `/no-such-page`.
  - For each path:
    - `page.goto(path)`;
    - run `findPii` over `body.innerText` with the denylist, and `findForbidden(…, PLACEHOLDER_RULES)` over the same text;
    - run `findPii(html, denylist).filter(f => f.rule === 'denylist')` over `page.content()`.
  - Each test asserts `expect(findings.map(f => \`${path}: ${f.rule}\`)).toEqual([])`, so the message never holds the matched text.
  - For APIs, it posts `{}` to `/api/contact` (home only) and scans the JSON text.
  - It does not call `/api/revalidate`, which needs a secret and isn't public.
- [ ] **Step 5: Write `e2e/blog/pii.spec.ts`.** It runs the PII and denylist checks (no placeholder rule, per Decision 1) over:
  - `STATIC_ROUTES`;
  - every `path` in `blog-articles.json`;
  - the response text of `GET /api/{contentful,notion,sanity}/posts?limit=100`, with the same headers and `maxRedirects: 0` as `e2e/blog/api.spec.ts`.
- [ ] **Step 6: Run the specs locally against a dev server.**
  - Sites: run `bun run dev:sites`, then `E2E_BASE_URL=http://localhost:4321 bunx playwright test --project=home --project=folio e2e/sites/pii.spec.ts`. Expected: PASS.
  - Then add a synthetic `+254 700 000 000` to the privacy page, run again, and expect FAIL with `/privacy: phone`. Revert it.
  - The blog run happens on its preview.
- [ ] **Step 7: Add the ARCHITECTURE.md Gates bullet, then commit** `test(e2e): scan every page and public api response for pii and placeholders`.

### Task 4: axe on every `apps/sites` page, both themes

**Files:**
- Modify: `e2e/folio/folio.spec.ts`, `e2e/home/home.spec.ts`.

**Interfaces:**
- Consumes: the axe pattern in `e2e/sites/chrome.spec.ts`, lines 63–83: the tag list and the `id: targets` mapping.

- [ ] **Step 1: Audit which pages are covered in which scheme.**
  - Already covered in both schemes:
    - `/`, `/privacy` and `/no-such-page` (shared, per site);
    - `/contact`.
  - Gaps:
    - home `/` and folio `/` with content, in dark (the existing tests run light only);
    - a folio detail page reached by clicking the first project card, in both schemes.
- [ ] **Step 2: Add a `for (const colorScheme of ['light', 'dark'] as const)` loop** to the home and folio main-page axe tests. Add a folio detail-page axe test in both schemes. If the list has no cards, skip it with the reason "no published project on this deployment".
- [ ] **Step 3: Run it locally.** Run `bunx playwright test --project=home --project=folio --grep "axe|accessibility violations"` against `bun run dev:sites` with real content. Expected: PASS. A violation here is a real defect: fix it in the component under `packages/ui` or `apps/sites`, with a unit test where the component has one.
- [ ] **Step 4: Commit** `test(e2e): run axe on every sites page in light and dark`.

### Task 5: Lighthouse CI per site on yggdrasil previews

**Files:**
- Create: `apps/sites/lighthouse/lighthouserc.cjs`, `apps/sites/lighthouse/login.cjs`.
- Create: `.github/workflows/lighthouse.yml`.

**Interfaces:**
- Consumes:
  - `e2e/lib/projects-cli.ts` (to decide which deployment is yggdrasil);
  - the secret `VERCEL_AUTOMATION_BYPASS_SECRET_SITES`.

This task is configuration. Its test is the workflow run itself, plus the deliberate violation in Task 7.

- [ ] **Step 1: Write `login.cjs`** as an LHCI `puppeteerScript` (see Decision 3). It:
  - sets the `site` cookie from `LHCI_SITE` for the URL's origin;
  - when `LHCI_BYPASS` is set, visits `${origin}/?x-vercel-protection-bypass=${LHCI_BYPASS}&x-vercel-set-bypass-cookie=true`;
  - closes the page.
- [ ] **Step 2: Write `lighthouserc.cjs`:**
  - `collect`:
    - `{ url: [process.env.LHCI_URL], numberOfRuns: 3, puppeteerScript: './login.cjs', settings: { disableStorageReset: true } }`.
  - `assert.assertions`:
    - `'largest-contentful-paint': ['error', { maxNumericValue: 2500, aggregationMethod: 'median' }]`;
    - `'cumulative-layout-shift': ['error', { maxNumericValue: 0.1, aggregationMethod: 'median' }]`.
  - `upload`:
    - `{ target: 'filesystem', outputDir: './.lighthouseci' }`.
- [ ] **Step 3: Write `lighthouse.yml`.**
  - It runs `on: deployment_status` when the state is `success` and `projects-cli` returns `--project=home`.
  - It uses `strategy.matrix.site: [home, folio]` and the job name `${{ matrix.site }}`.
  - It runs `bunx @lhci/cli@0.18.0 autorun --config=apps/sites/lighthouse/lighthouserc.cjs`, with:
    - `LHCI_URL` set to the deployment URL;
    - `LHCI_SITE` set to the matrix site;
    - `LHCI_BYPASS` set to the sites bypass secret.
  - It uploads `.lighthouseci` as an artifact on every run.
- [ ] **Step 4: Commit and push.** Read the first green run's reports: total JS and total CSS transfer size per site.
- [ ] **Step 5: Set the budgets from that run.** Add `resource-summary:script:size` and `resource-summary:stylesheet:size` assertions per site at the measured value plus 10%, rounded up to the next KB. Record the measured numbers in a comment next to them. Add the ARCHITECTURE.md Gates bullet. Commit `ci(sites): set lighthouse js and css budgets from the first green run`.

### Task 6: Sentry in `apps/sites`, tagged by site and environment

**Files:**
- Modify: `apps/sites/package.json` (`@sentry/astro@11.29.0`), `apps/sites/astro.config.mjs`, `apps/sites/src/env.d.ts`, `apps/sites/src/middleware.ts`, `apps/sites/src/layouts/Base.astro`, and the privacy page(s) that render the shared privacy copy.
- Create: `apps/sites/src/monitoring.ts`, `apps/sites/src/monitoring.spec.ts`, `apps/sites/sentry.client.config.ts`, `apps/sites/sentry.server.config.ts`.
- Test: `apps/sites/src/middleware.spec.ts`.

**Interfaces:**
- Produces: `sentryTags(site: string | undefined, vercelEnv: string | undefined): { site: string; environment: string }`.
  - `site` falls back to `'none'`.
  - `environment` is `vercelEnv ?? 'development'`.
- Produces: `sentryOptions(dsn: string | undefined)`. It returns `undefined` when there is no DSN, so Sentry stays off locally and in tests. Otherwise it returns:
  - `{ dsn, sendDefaultPii: false, tracesSampleRate: 0.2 }`.
  - The client config adds `browserTracingIntegration()`, which captures Web Vitals.
- Base.astro renders `<html lang="en" data-site={tags.site} data-environment={tags.environment}>`. The client config reads both values from `document.documentElement.dataset`.

- [ ] **Step 1: Write the failing tests.**
  - `monitoring.spec.ts`:
    - `sentryTags('folio', 'preview')` returns `{ site: 'folio', environment: 'preview' }`;
    - `sentryTags(undefined, undefined)` returns `{ site: 'none', environment: 'development' }`;
    - `sentryOptions(undefined)` returns `undefined`;
    - `sentryOptions('https://k@o0.ingest.sentry.io/1')` has `sendDefaultPii: false`.
  - `middleware.spec.ts` mocks `@sentry/astro` and checks that `getIsolationScope().setTags` is called with `{ site: 'home', environment: … }`:
    - for a page request;
    - for a redirect (Review Focus 5);
    - for a not-found request, with `site: 'none'`.
- [ ] **Step 2: Run `(cd apps/sites && bun run test)`.** Expected: FAIL.
- [ ] **Step 3: Implement the changes.**
  - Add `monitoring.ts` and the two config files.
  - Add the middleware tag call before the switch on `resolution.kind`.
  - Set the `data-*` attributes in Base.astro.
  - In astro.config, add the `sentry()` integration. Pass `sourceMapsUploadOptions` only when `SENTRY_AUTH_TOKEN` is set.
  - Add `PUBLIC_SENTRY_DSN` to `env.d.ts`.
  - Add the privacy copy from Decision 7.
- [ ] **Step 4: Run `(cd apps/sites && bun run test:coverage)`, root `bun run typecheck`, `bun run lint`, then `bun run build:sites && bun run check:bundle`.** Expected: all exit 0. The bundle guard must stay green, since the DSN is not a secret pattern.
- [ ] **Step 5: Add the ARCHITECTURE.md bullet** under Operations: the Sentry tags and where they come from. **Then commit** `feat(sites): report errors and web vitals to sentry, tagged by site and environment`.

### Task 7: Scheduled smoke on every production domain, and proof that each gate bites

**Files:**
- Modify: `.github/workflows/e2e.yml`.
- Modify: `docs/superpowers/plans/2026-11-12-sites-roadmap.md` (mark the P12 row **Written**, or **Done** when merged).
- Modify: the #930 runbook issue, adding the `SMOKE_SITES_LIVE` step (as a comment, only with Brian's go-ahead).

- [ ] **Step 1: Turn the "Production smoke" step into a scheduled matrix job, `smoke`.**
  - `blog` runs against `https://blog.brianlusina.com` with `--project=blog`.
  - `home` and `folio` run against `https://brianlusina.com` and `https://folio.brianlusina.com`, with `--project=home` and `--project=folio`.
  - Each run uses `--grep @smoke`.
  - home and folio carry `if: matrix.site == 'blog' || vars.SMOKE_SITES_LIVE == 'true'` (Decision 2).
  - `fail-fast: false`, so one domain down doesn't hide the others.
  - The full-suite job keeps `if: github.event_name != 'schedule'`.
- [ ] **Step 2: Validate the workflow** with `act -l` (or `actionlint` if available). Then trigger `workflow_dispatch` against the blog after push, if Brian wants a live check. Expected: the blog smoke passes, and home and folio are skipped while the variable is unset.
- [ ] **Step 3: Commit** `ci(e2e): smoke-test every production domain on the schedule`.
- [ ] **Step 4: Prove each gate.** This needs Brian's go-ahead to push a throwaway branch and open a draft PR. The branch `claude/p12-gate-proof` carries one commit per violation:
  - a synthetic `+254 700 000 000` on the home privacy page (PII guard);
  - a literal `ghp_` followed by 36 letters, in a client island string (bundle guard). It must be a literal, because a string built at runtime never reaches the bundle;
  - a `<img>` without `alt` on folio (axe);
  - a 3 MB inline script on home (Lighthouse JS budget).

  Expected: each named check is red on that PR. Then the PR is closed unmerged, and the branch is deleted.
