# Shared chrome and contact (P8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give home and folio their shared header, footer, 404 and privacy pages, and give every app one contact handler, used by a shared form on `brianlusina.com/contact` and by the blog's existing route.

**Architecture:**
- **`packages/server` (new):** a framework-neutral form handler. It works on a plain `{ method, body, ip }` request, so it isn't tied to Vercel or Astro.
  - It does Zod validation, Turnstile verification, and a per-IP rate limit kept in Upstash Redis, falling back to memory, before delivering through Resend.
  - Thin adapters mount it as a Vercel function (blog) or an Astro API route (sites).
- **`packages/ui`:** gains the chrome components and the contact form, all router-agnostic and free of Zod.
- **`apps/sites`:** wires them in. Its links between sites come from the site registry (`siteUrl`).

**Tech Stack:** Bun workspaces, TypeScript, Zod 3, React 18, Astro 7, Vitest, Testing Library, Storybook 8, Playwright with `@axe-core/playwright`. The Upstash REST API, Cloudflare Turnstile and Resend are all called over `fetch`, with no SDKs.

**Spec:** `docs/superpowers/specs/2026-11-10-sites-design.md` §5.1 (shared: header, footer, theme, 404, privacy, contact), §6.1 (privacy lives as Markdown in the repo), §6.4 (every tracker the privacy page lists), §7 (gates). Issues #934 and #935, building on #852. Roadmap: P8.

**Decisions Brian made for this plan:**
1. **Links:** the header and footer links come from the site registry now. Sanity Site settings and Profile links arrive in P10.
2. **Rate limit:** Upstash Redis over REST, with the in-memory limit as the fallback.
3. **Contact page:** `/contact` on home only. Folio links to it.
4. **Privacy text:** Claude drafts it from what the code does, and Brian reviews it in the PR.

## Global Constraints

- **The blog's look and behaviour don't change** (spec §2: the blog adopts shared pieces only after cutover):
  - Only `apps/blog/api/contact.ts`, `apps/blog/api/subscribe.ts` and `apps/blog/shared/forms.ts` change, plus deleting `apps/blog/api/_forms/handler.ts`.
  - The blog's form UI, its client-side validation messages, and its built CSS stay byte-identical (`cmp` against `develop`'s build).
  - The blog shows no Turnstile widget and doesn't require Turnstile (#935: "The captcha widget on the blog waits until after cutover").
- **The blog's functions are CommonJS:** every runtime dependency of `packages/server` must load with `require()` under `--no-experimental-require-module`. `packages/server/dependencies.spec.ts` checks this, as in `packages/cms`. The only runtime dependency is `zod` (the blog's version, `^3.25.76`).
- **Rate limit values are unchanged:** 5 requests per IP per form per 10 minutes (`RATE_LIMIT_MAX_REQUESTS = 5`, `RATE_LIMIT_WINDOW_MS = 600_000`). The Resend timeout stays `10_000` ms.
- **Contact on the sites requires Turnstile:** `TURNSTILE_SECRET_KEY` is in the env list, so the form answers 503 while it's missing. The public site key is `PUBLIC_TURNSTILE_SITE_KEY`. Nothing secret uses a `PUBLIC_` prefix (spec §8).
- **The site comes from where the handler is mounted, never from the request body.** The email text carries a `Site: <id>` line on every message, the blog's included (spec §5.1: "Messages include which site they came from").
- **Header and footer links:**
  - Links between home, folio and blog come only from `siteUrl` (`apps/sites/src/sites/urls.ts`), so staging links to staging and a preview switches with `?site=`.
  - The labels are exactly `Home`, `Folio` and `Blog`.
  - The current site's link carries `aria-current="true"`.
- **Lockfile:** no `name@version` leaves the root `bun.lock` (set diff against `develop`).
- **Coverage:** at least 85% lines per package and app.
- **axe:** zero violations (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) on the sites' `/`, `/privacy`, `/contact` and 404 pages, in both light and dark (spec §7).

## Review Focus

1. **Upstash slow, down or misconfigured:** a store that hangs past 1,000 ms, answers non-2xx or isn't configured makes the limiter fall back to its in-memory count for that request. The form never answers 500, and never waits on the store longer than that. Task 1 pins this.
2. **Turnstile unavailable or forged:**
   - a missing token or `success: false` answers 400 and sends nothing;
   - a siteverify network error or timeout answers 502 and sends nothing;
   - nothing is ever delivered without `success: true`.

   Task 1 pins this.
3. **A reader picking the site:** a body with `site: 'blog'` posted to home's route still records `Site: home`. Task 2 pins this.
4. **Header injection through the subject:** a `name` or `subject` with CR/LF goes into the email subject with each line break collapsed to one space. Task 2 pins this.
5. **Caching a form answer:** any non-GET/HEAD response from `apps/sites` is `private, no-store`, whatever the environment, and folio has no `/api/contact` (404). Task 5 pins the first, Task 6 the second.

---

### Task 1: `packages/server` form core (rate limit, Turnstile, handler)

**Files:**
- Create in `packages/server/`:
  - `package.json` (`@brianlusina/server`, private, `main`/`types` `index.ts`, dependency `zod: ^3.25.76`, scripts and devDependencies as in `packages/flags`);
  - `tsconfig.json` and `vitest.config.ts` (copy `packages/flags`'s);
  - `index.ts`, `dependencies.spec.ts` (copy `packages/cms/dependencies.spec.ts`);
  - `src/forms/rateLimit.ts`, `src/forms/turnstile.ts`, `src/forms/handler.ts`, each with a `*.spec.ts` beside it.
- Modify: `Dockerfile` (`COPY packages/server/package.json packages/server/`, after the `flags` line).

**Interfaces:**
- Produces:
  - `type FormRequest = { method: string; body: unknown; ip: string }`
  - `type FormResponse = { status: number; body: Record<string, unknown>; headers?: Record<string, string> }`
  - `type RateLimitStore = { hit(key: string, windowMs: number): Promise<number> }` (the count after this hit)
  - `memoryStore(now?: () => number): RateLimitStore`
  - `upstashStore(options: { url: string; token: string; fetch?: typeof fetch; timeoutMs?: number }): RateLimitStore`, where `timeoutMs` defaults to `UPSTASH_TIMEOUT_MS = 1_000`
  - `createRateLimiter(options: { store?: RateLimitStore; fallback?: RateLimitStore; max?: number; windowMs?: number }): (key: string) => Promise<boolean>` (true means limited)
  - `rateLimitStoreFromEnv(env: Record<string, string | undefined>): RateLimitStore | undefined`, which uses `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`
  - `verifyTurnstile(token: string | undefined, options: { secret: string; ip: string; fetch?: typeof fetch }): Promise<'passed' | 'failed' | 'unavailable'>`
  - `createFormHandler<Schema, Env>(options: { form: string; schema: Schema; env: readonly Env[]; turnstile?: boolean; deliver: (values, env) => Promise<Response>; isAlsoDelivered?: (status: number, body: string) => boolean; rateLimiter?: (key: string) => Promise<boolean>; processEnv?: Record<string, string | undefined> }): (request: FormRequest) => Promise<FormResponse>`
  - `resend(path: string, apiKey: string, body: object): Promise<Response>`, moved unchanged from the blog
  - `RESEND_TIMEOUT_MS = 10_000`

- [ ] **Step 1: Write the failing rate-limit tests** in `src/forms/rateLimit.spec.ts`:
  - `memoryStore counts hits per key and resets after the window`: with a fake `now`, three hits on `a` return 1, 2, 3, and a hit on `b` returns 1. After `windowMs`, `a` returns 1.
  - `upstashStore increments and sets the expiry in one pipeline call`: `fetch` is called once with `${url}/pipeline`, `Authorization: Bearer <token>`, and body `[["INCR","k"],["PEXPIRE","k","600000","NX"]]`. A reply of `[{"result":3},{"result":0}]` gives `3`.
  - `upstashStore rejects on a non-2xx answer, a malformed body, and a request slower than its timeout` (fake timers, `timeoutMs: 1000`).
  - `createRateLimiter allows 5 hits in the window and limits the 6th`: these values are the defaults.
  - `createRateLimiter falls back to the in-memory count when the store rejects`: a rejecting store and an explicit `fallback: memoryStore()`. The first 5 calls return false and the 6th true. Nothing throws.
  - `two limiters sharing one store enforce one limit`: two `createRateLimiter` calls over the same `memoryStore()` share the count (#852's "holds across two instances").
  - `rateLimitStoreFromEnv gives undefined unless both Upstash variables are set`.
- [ ] **Step 2: Run** `bun run --filter @brianlusina/server test`. Expected: FAIL, the module isn't found.
- [ ] **Step 3: Implement `src/forms/rateLimit.ts`:**
  - Keys come in from the handler as `rl:<form>:<ip>`.
  - `upstashStore` uses `AbortSignal.timeout(timeoutMs)`.
  - `createRateLimiter` catches a store rejection, `console.warn`s it, and hits `fallback` (default: a module-level `memoryStore()`).
- [ ] **Step 4: Write the failing Turnstile tests** in `src/forms/turnstile.spec.ts`:
  - `verifyTurnstile posts the secret, token and IP form-encoded to siteverify`: one POST to `https://challenges.cloudflare.com/turnstile/v0/siteverify`, body `secret=s&response=t&remoteip=203.0.113.1`, giving `'passed'` for `{ success: true }`.
  - `verifyTurnstile fails a missing token without calling siteverify`: `undefined` and `''` give `'failed'` with zero `fetch` calls.
  - `verifyTurnstile fails success: false`.
  - `verifyTurnstile reports a network error, non-2xx answer or timeout as unavailable`.
- [ ] **Step 5: Implement `src/forms/turnstile.ts`** with a `TURNSTILE_TIMEOUT_MS = 5_000` timeout. Run the tests. Expected: PASS.
- [ ] **Step 6: Write the failing handler tests** in `src/forms/handler.spec.ts`.
  - Use a `z.object({ email: z.string().email(), website: z.string().optional() })` schema, an injected `rateLimiter`, `processEnv`, and a fake `deliver`.
  - Port each case from `apps/blog/api/_forms/handlers.spec.ts`, now against `FormRequest` and `FormResponse`:
    - 405 with `Allow: POST`;
    - 503 while an env name is missing;
    - 429 when limited;
    - a filled honeypot answers 200 and delivers nothing;
    - 400 with `fieldErrors`;
    - 400 for a non-object body;
    - 200 on delivery;
    - 200 when `isAlsoDelivered`;
    - 502 when Resend answers an error or rejects.
  - Add:
    - `with turnstile: true, a missing or failed token answers 400 { error: 'The captcha check failed. Please try again.' } and delivers nothing`;
    - `with turnstile: true, an unavailable siteverify answers 502 and delivers nothing`;
    - `with turnstile: true, TURNSTILE_SECRET_KEY is required like any other env name` (503 without it);
    - `the token is read from body.turnstileToken and is not passed to deliver`;
    - `the rate-limit key names the form and the IP` (the injected limiter sees `rl:contact:203.0.113.9`).
- [ ] **Step 7: Implement `src/forms/handler.ts`.**
  - **Order:** method, then env, then rate limit, then honeypot, then Turnstile, then schema, then deliver.
  - **Defaults:** `rateLimiter` defaults to `createRateLimiter({ store: rateLimitStoreFromEnv(processEnv) })`, created once per handler. `processEnv` defaults to `process.env`.
  - **Logging:** the logs say what Resend answered, as the blog's handler does.
  - **Exports:** `index.ts` exports everything in Produces.
- [ ] **Step 8: Run** `bun run --filter @brianlusina/server test:coverage && bun run --filter @brianlusina/server typecheck && bun run --filter @brianlusina/server lint`. Expected: PASS, with at least 85% lines. `dependencies.spec.ts` passes for `zod`.
- [ ] **Step 9: Commit** `feat(server): shared form handler with Turnstile and a durable rate limit` (Refs #935, #852).

### Task 2: contact handler, adapters, and the blog on the shared handler

**Files:**
- Create in `packages/server/`:
  - `schemas.ts`: browser-safe, imports only `zod`;
  - `src/contact/contact.ts` and its spec;
  - `src/adapters/vercel.ts`, `src/adapters/fetch.ts`, and `src/adapters/adapters.spec.ts`.
- Modify in `apps/blog/`:
  - `shared/forms.ts`: re-export `contactSchema`, `subscribeSchema`, `ContactValues` and `SubscribeValues` from `@brianlusina/server/schemas`, keeping its comment;
  - `api/contact.ts`, `api/subscribe.ts`;
  - `package.json`: `@brianlusina/server: workspace:*`.
- Delete: `apps/blog/api/_forms/handler.ts`. Keep `apps/blog/api/_forms/handlers.spec.ts` as the blog's parity test.

**Interfaces:**
- Consumes: Task 1's `createFormHandler`, `resend` and `FormRequest`/`FormResponse`.
- Produces:
  - `schemas.ts`: `contactSchema` and `subscribeSchema`, moved verbatim from `apps/blog/shared/forms.ts`, so the messages are unchanged; plus their value types.
  - `type ContactSite = 'blog' | 'home' | 'folio'`
  - `createContactHandler(options: { site: ContactSite; turnstile: boolean }): (request: FormRequest) => Promise<FormResponse>`. The env is `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, plus `TURNSTILE_SECRET_KEY` when `turnstile`.
  - `createSubscribeHandler(): (request: FormRequest) => Promise<FormResponse>`: the blog's subscribe options, moved.
  - `toVercelHandler(handler): (req: VercelRequest, res: VercelResponse) => Promise<VercelResponse>`. It takes the IP from the first `x-forwarded-for` entry, else `req.socket.remoteAddress`, else `'unknown'`, and the method and body from `req`.
  - `toFetchHandler(handler): (request: Request, ip: string) => Promise<Response>`. A body that isn't JSON reaches the handler as `undefined`, so it answers 400 like the blog's.

- [ ] **Step 1: Write the failing contact tests** in `src/contact/contact.spec.ts`:
  - `emails the owner with the site named, and replies going to the reader`: for `site: 'home'`, the Resend body is `{ from, to, reply_to: 'ada@example.com', subject: 'Contact form: Hello', text: 'From: Ada <ada@example.com>\nSite: home\n\nLovely site.' }`.
  - `records the mounted site even when the body names another` (Review Focus 3): body `{ ...message, site: 'blog' }` on a `home` handler gives `Site: home`.
  - `collapses line breaks in the subject` (Review Focus 4): subject `'Hi\r\nBcc: x@y.z'` gives `'Contact form: Hi Bcc: x@y.z'`. With an empty subject, name `'Ada\nEve'` gives `'Contact form: message from Ada Eve'`.
  - `requires TURNSTILE_SECRET_KEY only when turnstile is on`.
- [ ] **Step 2: Write the failing adapter tests** in `src/adapters/adapters.spec.ts`:
  - `toVercelHandler passes method, body and the first forwarded IP, and writes status, headers and JSON`.
  - `toFetchHandler answers a non-JSON body with 400, and writes status, headers and JSON`.
- [ ] **Step 3: Run** `bun run --filter @brianlusina/server test`. Expected: FAIL, the modules aren't found.
- [ ] **Step 4: Implement** `schemas.ts`, `contact.ts` and the adapters, and export them from `index.ts` (all but `schemas.ts`, which has its own entry). The blog's `@vercel/node` types are type-only imports.
- [ ] **Step 5: Switch the blog.**
  - `api/contact.ts` becomes `export default toVercelHandler(createContactHandler({ site: 'blog', turnstile: false }))`.
  - `api/subscribe.ts` becomes `export default toVercelHandler(createSubscribeHandler())`.
  - `shared/forms.ts` re-exports from `@brianlusina/server/schemas`.
  - In `handlers.spec.ts`, update the one expected `text` to `'From: Ada <ada@example.com>\nSite: blog\n\nLovely site.'`. That's the spec-required site line, and the only change. Every other case stays as it is.
- [ ] **Step 6: Run:**

  ```bash
  bun run test && bun run typecheck && bun run typecheck:api && bun run typecheck:server && bun run lint && bun run build
  ```

  Expected: PASS. The blog's `handlers.spec.ts` and `ContactForm.spec.tsx` pass, and the blog's built CSS `cmp`s identical to `develop`'s.
- [ ] **Step 7: Commit** `feat(server): one contact handler, and the blog's forms on it` (Refs #935).

### Task 3: `packages/ui` chrome: header, footer, cookie settings, 404

**Files:**
- Create in `packages/ui/src/site-chrome/`:
  - `SiteHeader.tsx`, `SiteFooter.tsx`, `CookieSettingsButton.tsx`, `NotFound.tsx`;
  - a `*.spec.tsx` and `*.stories.tsx` for each.
- Modify: `packages/ui/index.ts` (export them, and `type SiteNavLink`).

**Interfaces:**
- Consumes: `ThemeToggle` and `openConsentSettings` (already in `packages/ui`).
- Produces:
  - `type SiteNavLink = { id: 'home' | 'folio' | 'blog'; label: string; href: string }`
  - `SiteHeader: FC<{ links: SiteNavLink[]; current: SiteNavLink['id']; homeHref: string }>`
    - It renders `<header>` with a brand link `Brian Lusina` to `homeHref`, and `<nav aria-label="Sites">` with one plain `<a>` per link.
    - The current site's link carries `aria-current="true"`.
    - `ThemeToggle` sits at the end.
  - `SiteFooter: FC<{ links: SiteNavLink[]; current: SiteNavLink['id']; privacyHref: string; contactHref: string; children?: ReactNode }>`
    - It renders `<footer>` with `<nav aria-label="Footer">` holding the site links, `Privacy` and `Contact`, then `children` (the cookie-settings slot), then `© <current year> Brian Lusina`.
  - `CookieSettingsButton: FC`: a text button labelled `Cookie settings` that calls `openConsentSettings()`.
  - `NotFound: FC<{ homeHref: string }>`: `<main>` with the heading `Page not found`, one sentence (`That page doesn't exist, or it has moved.`), and a link `Go to the home page` to `homeHref`.

- [ ] **Step 1: Write the failing specs:**
  - `SiteHeader marks the current site and links the others`: three links named `Home`, `Folio` and `Blog` with their hrefs; only `current` has `aria-current="true"`; the brand links to `homeHref`; a theme toggle is present.
  - `SiteFooter links privacy, contact and every site, then renders its children`: children appear inside the footer, and the year is `new Date().getFullYear()`.
  - `CookieSettingsButton opens the consent settings`: a `consent:open-settings` listener on `window` fires once on click.
  - `NotFound links home`.
- [ ] **Step 2: Run** `bun run --filter @brianlusina/ui test`. Expected: FAIL, the modules aren't found.
- [ ] **Step 3: Implement** the four components with Tailwind utilities and the design tokens (`border-border`, `bg-background`, `text-muted-foreground`, …). Add stories:
  - `SiteHeader`, current `home` and current `folio`;
  - `SiteFooter`, with and without `CookieSettingsButton`;
  - `NotFound`.
- [ ] **Step 4: Run** `bun run --filter @brianlusina/ui test:coverage && bun run --filter @brianlusina/ui typecheck && bun run storybook:build && bun run build`. Expected: PASS, and the blog's CSS is still identical: the blog scans `uiContentWithoutConsent`, and that list must now also exclude `src/site-chrome/**` and `src/contact/**`.
  - Add both globs to `uiContentWithoutConsent` and assert that in `tailwind-preset.spec.ts`. That's this task's red-green on the preset.
  - The sites' Tailwind config keeps the full `uiContent`.
- [ ] **Step 5: Commit** `feat(ui): shared site header, footer, cookie settings and 404` (Refs #934).

### Task 4: `packages/ui` contact form with Turnstile

**Files:**
- Create in `packages/ui/src/contact/`:
  - `ContactForm.tsx`, `Turnstile.tsx`;
  - `ContactForm.spec.tsx`, `Turnstile.spec.tsx`, `ContactForm.stories.tsx`.
- Modify: `packages/ui/index.ts`.

**Interfaces:**
- Produces:
  - `type ContactFields = { name: string; email: string; subject: string; message: string }`
  - `type ContactOutcome = 'success' | 'failure'`
  - `ContactForm: FC<{ action: string; validate?: (values: ContactFields) => Partial<Record<keyof ContactFields, string>>; turnstileSiteKey?: string; onResult?: (outcome: ContactOutcome) => void }>`
  - `Turnstile: FC<{ siteKey: string; onToken: (token: string | undefined) => void }>`
    - It loads `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` once, then calls `window.turnstile.render(container, { sitekey, callback, 'expired-callback', 'error-callback' })`.
    - On unmount it calls `window.turnstile.remove`.

- [ ] **Step 1: Write the failing `ContactForm` specs** (fetch stubbed):
  - `labels every field and marks the required ones`: `Name`, `Email`, `Subject (optional)`, `Message`; `required` on name, email and message; `maxLength` 100, 150 and 5000; plus a hidden honeypot `website` that's `aria-hidden` with `tabIndex={-1}`.
  - `shows validate's errors inline and does not post`: each error has `role` text linked by `aria-describedby`, its field has `aria-invalid="true"`, and `fetch` isn't called.
  - `posts the fields, the honeypot and the Turnstile token as JSON to action`: body `{ name, email, subject, message, website: '', turnstileToken }`.
  - `shows the server's field errors from a 400`.
  - `shows success, clears the form and reports success on 200`: the status region (`role="status"`) reads `Thanks, your message is on its way.`, and `onResult('success')`.
  - `shows a retry message and reports failure on 429, 502, 503 or a network error`:
    - 429 shows `Too many messages. Please try again in a few minutes.`;
    - anything else shows `Your message could not be sent. Please try again later.`;
    - in both cases `onResult('failure')`.
  - `disables submit while sending, and until Turnstile gives a token when a site key is set`.
- [ ] **Step 2: Write the failing `Turnstile` specs:**
  - `injects the script once and renders explicitly with the site key`: a fake `window.turnstile`.
  - `passes the token, and undefined on expiry or error`.
  - `removes the widget on unmount`.
- [ ] **Step 3: Run** `bun run --filter @brianlusina/ui test`. Expected: FAIL, the modules aren't found.
- [ ] **Step 4: Implement** both components. The form uses native constraints plus `validate`, with no Zod in `packages/ui`. Stories: idle, field errors, success, and failure (with fetch mocked in the story).
- [ ] **Step 5: Run** `bun run --filter @brianlusina/ui test:coverage && bun run --filter @brianlusina/ui typecheck && bun run storybook:build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(ui): shared contact form with Turnstile` (Refs #935).

### Task 5: `apps/sites` chrome, 404, privacy, and no-store for non-GET requests

**Files:**
- Create:
  - `apps/sites/src/sites/links.ts` and `links.spec.ts`;
  - `apps/sites/src/analytics.ts` and `analytics.spec.ts`;
  - `apps/sites/src/components/PrivacyPage.astro`;
  - `apps/sites/src/pages/home/privacy.astro`, `apps/sites/src/pages/folio/privacy.astro`;
  - `packages/ui/content/privacy.md`;
  - `e2e/sites/chrome.spec.ts`.
- Modify:
  - `apps/sites/src/layouts/Site.astro`: header, footer, and `CookieSettingsButton` in the footer when `flags.analytics`;
  - `apps/sites/src/pages/404.astro`;
  - `apps/sites/src/middleware.ts` and `middleware.spec.ts`;
  - `apps/sites/src/components/SiteAnalytics.tsx`: use the shared instance;
  - `apps/sites/src/sites/routes.ts`: add `/privacy` to both sites and `/contact` to home.

**Interfaces:**
- Consumes: Task 3's components and `SiteNavLink`; `siteUrl`, `registry` and `locals.site`.
- Produces:
  - `siteLinks(from: { env: EnvName | 'preview'; origin: string }, registry: RegistryConfig): SiteNavLink[]`: Home, Folio and Blog, in that order, each `siteUrl(target, '/', from, registry)`.
  - `contactUrl(from, registry): string`, which is `siteUrl('home', '/contact', from, registry)`.
  - `siteAnalytics(options: { site: SiteId; isProduction: boolean; measurementId: string | undefined }): SiteAnalytics`: one instance per page, shared by every island, memoized per `site`.

- [ ] **Step 1: Write the failing unit tests:**
  - `links.spec.ts`:
    - `siteLinks links each site in the page's environment`: production gives `https://brianlusina.com/`, `https://folio.brianlusina.com/` and `https://blog.brianlusina.com/`; staging gives the `staging.` hosts; a preview gives `<origin>/?site=home`, `<origin>/?site=folio` and `https://staging.blog.brianlusina.com/`.
    - `contactUrl always points at home`: on folio in production, it's `https://brianlusina.com/contact`.
  - `analytics.spec.ts`: `siteAnalytics returns one instance per site` (`createAnalytics` mocked, called once for two calls).
  - `middleware.spec.ts`: `never edge-caches an answer to a POST, even in production` (Review Focus 5): a POST to `https://brianlusina.com/api/contact` gives `private, no-store`.
- [ ] **Step 2: Run** `bun run --filter sites test`. Expected: FAIL.
- [ ] **Step 3: Implement** `links.ts`, `analytics.ts` and the middleware rule: `request.method` other than `GET` or `HEAD` makes the response uncacheable. Then wire it up:
  - `Site.astro` renders `SiteHeader` above the slot and `SiteFooter` below it, using `siteLinks(...)`, `privacyHref="/privacy"` and `contactHref={contactUrl(...)}`.
  - `404.astro` renders `Site` and `NotFound homeHref="/"` when `Astro.locals.site` is set. With no site (an unknown host), it renders `Base` and `NotFound homeHref="https://brianlusina.com/"`.
- [ ] **Step 4: Write `packages/ui/content/privacy.md`.**
  - **Frontmatter:** `title: Privacy` and `updated: 2026-11-29`.
  - **Sections, from what the code does:**
    - who runs the sites;
    - **Vercel Web Analytics**: every site, cookieless, counts visits;
    - **Google Analytics 4**: home and folio only after Accept; `_ga` cookies on `.brianlusina.com`; retention as set in GA4; Google Signals off. The blog today loads Firebase/GA4 without asking, until it adopts the banner;
    - **cookies**: `consent` (1 year), `theme` (1 year), `site` (previews only), `_ga*`;
    - **the contact form**: name, email, subject, message and site, sent by Resend to Brian's inbox. Cloudflare Turnstile checks the request. The IP is kept by Upstash for 10 minutes for the rate limit;
    - **the blog's newsletter**: the email address is kept in a Resend audience;
    - hosting logs (Vercel);
    - how to change or withdraw consent: the `Cookie settings` link;
    - how to ask for removal: the contact form.
  - **No placeholders, no personal addresses or phone numbers** (spec §5.4).
  - `PrivacyPage.astro` renders it inside `Site` with `import { Content, frontmatter } from '@brianlusina/ui/content/privacy.md'`. If Astro can't import Markdown from the workspace package, the ruling is to import it by relative path, `../../../../packages/ui/content/privacy.md`. Record that in the ledger.
- [ ] **Step 5: Write `e2e/sites/chrome.spec.ts`** (`@smoke`, runs in both the `home` and `folio` projects):
  - `links the other sites and marks this one`: the nav `Sites` has `Home`, `Folio` and `Blog`. The project's own site has `aria-current="true"`. Following the other site's link reaches a page whose header marks that site.
  - `keeps the chosen theme across a reload`: toggle to dark, reload, and `<html>` still has class `dark`.
  - `shows the shared 404 with a link home for an unknown path`: `/no-such-page` has status 404, heading `Page not found`, and a link `Go to the home page` to `/`.
  - `serves the privacy page from the footer`: the footer `Privacy` link leads to a page with heading `Privacy`.
  - `has no axe violations in light and dark` on `/`, `/privacy` and `/no-such-page` (tags as in Global Constraints).
- [ ] **Step 6: Run** the unit tests and the local E2E against `astro dev`. Expected: PASS for `home` and `folio`, the existing smoke and consent tests included.

  ```bash
  bun run --filter sites test:coverage && bun run build:sites
  ```

  ```bash
  env -u HTTPS_PROXY -u HTTP_PROXY -u https_proxy -u http_proxy PW_CHROMIUM_PATH=/opt/pw-browsers/chromium E2E_BASE_URL=http://127.0.0.1:4321 bunx playwright test --project home --project folio --trace off
  ```

- [ ] **Step 7: Commit** `feat(sites): shared header, footer, 404 and privacy page` (Refs #934).

### Task 6: `apps/sites` contact page and route

**Files:**
- Create:
  - `apps/sites/src/pages/home/contact.astro`;
  - `apps/sites/src/pages/home/api/contact.ts` and its `contact.spec.ts` (in `src/pages/home/api/`, included by the sites Vitest config);
  - `apps/sites/src/components/Contact.tsx` and `Contact.spec.tsx`;
  - `e2e/home/contact.spec.ts`.
- Modify:
  - `apps/sites/package.json`: `@brianlusina/server: workspace:*`;
  - `apps/sites/src/env.d.ts`: `PUBLIC_TURNSTILE_SITE_KEY` in `ImportMetaEnv`.

**Interfaces:**
- Consumes: Task 2's `createContactHandler` and `toFetchHandler`, and `contactSchema` from `@brianlusina/server/schemas`; Task 4's `ContactForm`; Task 5's `siteAnalytics`.
- Produces:
  - `POST /api/contact` on home only: `export const POST: APIRoute = ({ request, clientAddress }) => handle(request, clientAddress)`, where `handle = toFetchHandler(createContactHandler({ site: 'home', turnstile: true }))`, created once at module scope.
  - `Contact: FC<{ site: SiteId; isProduction: boolean; measurementId: string | undefined; turnstileSiteKey: string | undefined }>`: it renders `ContactForm` with `action="/api/contact"`, `validate` from `contactSchema` (Zod `fieldErrors`, first message per field), and `onResult`, which sends `siteAnalytics(...).event({ name: 'contact_submit', outcome })`.

- [ ] **Step 1: Write the failing tests:**
  - `contact.spec.ts`:
    - `answers through the shared handler with the client address and site home`: mocks `fetch` for Resend and Turnstile, and sets the env. The Resend `text` contains `Site: home`, and Turnstile gets `remoteip` equal to `clientAddress`.
    - `answers 400 to a body that is not JSON`.
  - `Contact.spec.tsx`:
    - `validates with the shared schema`: an empty submit shows `Please enter your name.`, `Please enter your email address.` and `Please enter a message.`;
    - `reports the outcome to analytics`: `siteAnalytics` mocked, then `event({ name: 'contact_submit', outcome: 'success' })`.
- [ ] **Step 2: Run** `bun run --filter sites test`. Expected: FAIL, the modules aren't found.
- [ ] **Step 3: Implement** the route, the island and `contact.astro`. The page renders `Site site="home" title="Contact"` with an `<h1>Contact</h1>` and `<Contact client:load … turnstileSiteKey={import.meta.env.PUBLIC_TURNSTILE_SITE_KEY} />`.
- [ ] **Step 4: Write `e2e/home/contact.spec.ts`** (`@smoke`, `home` project; the endpoint is mocked with `page.route('**/api/contact', …)`, so no email or captcha is ever sent):
  - `sends a message and confirms it`: on a 200 mock, the form clears and the status reads `Thanks, your message is on its way.`
  - `shows the server's field errors`: a 400 mock with `{ fieldErrors: { email: ['Please enter a valid email address.'] } }` shows that error by the email field.
  - `has no axe violations in light and dark`.
  - `folio has no contact route`: a POST to folio's `/api/contact` gives 404. This one runs in the `folio` project, with the test in `e2e/folio/smoke.spec.ts`.

  The submit button is disabled until Turnstile gives a token, and the deployment sets `PUBLIC_TURNSTILE_SITE_KEY`, so the test answers `challenges.cloudflare.com` with a stub script that defines `window.turnstile.render` calling `callback('e2e-token')`. Put that in a fixture helper in `e2e/home/contact.spec.ts`.
- [ ] **Step 5: Run** the unit tests, `build:sites`, and the local E2E as in Task 5 Step 6. Expected: PASS.
- [ ] **Step 6: Commit** `feat(sites): contact page on home, on the shared handler` (Refs #935).

### Task 7: docs and final gates

**Files:**
- Create: `packages/server/README.md`. It covers:
  - the order the handler checks things in;
  - the env names per mount;
  - the rate limit and its fallback;
  - Turnstile on the sites and not the blog;
  - the CommonJS constraint.
- Modify:
  - `docs/ARCHITECTURE.md`:
    - Source layout row for `packages/server`;
    - the Forms section (#852: Turnstile and the durable limit);
    - remove the "best-effort rate limit / no CAPTCHA" known-limits row;
    - Configuration rows for `TURNSTILE_SECRET_KEY`, `PUBLIC_TURNSTILE_SITE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, and `RESEND_API_KEY`/`CONTACT_*` on `yggdrasil`;
    - an `apps/sites` "Shared chrome" paragraph;
    - the "Not yet" line in "Analytics and consent" (privacy page done; settings link done);
  - `AGENTS.md`: one line on `packages/server` and shared forms;
  - the roadmap: P8 Written; P10 notes that Site settings and Profile links feed the header and footer.

- [ ] **Step 1: Write the docs.** Check every `docs/ARCHITECTURE.md#…` anchor the new text links to.
- [ ] **Step 2: Run the final gates:**

  ```bash
  bun run test && bun run test:coverage && bun run typecheck && bun run typecheck:api && bun run typecheck:server && bun run typecheck:e2e && bun run lint && bun run build && bun run build:sites && bun run storybook:build
  ```

  Then the Playwright `lib` project, the local `home`/`folio` E2E, the blog CSS `cmp` against `develop`'s build, and the lockfile set diff. Expected: all pass.
- [ ] **Step 3: Commit** `docs: describe shared chrome, the privacy page and the contact handler` (Refs #934, #935). Push, then ask Brian before opening the PR against `develop`.

## Out of repo (Brian)

1. **Cloudflare Turnstile:** create a widget for `brianlusina.com`, `staging.brianlusina.com` and the `yggdrasil` preview domain. On `yggdrasil`, set `PUBLIC_TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (secret, server-only) for Preview and Production.
2. **Upstash Redis:** create a free database. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on both the `journal` and `yggdrasil` projects. Without them, both fall back to the in-memory limit.
3. **Resend on `yggdrasil`:** set `RESEND_API_KEY`, `CONTACT_TO_EMAIL` and `CONTACT_FROM_EMAIL`, the same values as the blog's.
4. **Review the privacy text** in the PR. It isn't legal advice: check the GA4 retention period it states against the property's setting.
