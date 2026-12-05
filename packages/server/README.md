# @brianlusina/server

Server-side form handling shared by the blog and the sites. `index.ts` is server-only; `schemas.ts` holds the zod schemas and is browser-safe, so forms validate with the same rules the server does.

## Mounts

| Mount | Handler | Env |
|---|---|---|
| Blog `api/contact` (Vercel function) | `toVercelHandler(createContactHandler({ site: 'blog', turnstile: false }))` | `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` |
| Blog `api/subscribe` (Vercel function) | `toVercelHandler(createSubscribeHandler())` | `RESEND_API_KEY`, `RESEND_AUDIENCE_ID` |
| Home `POST /api/contact` (Astro route) | `toFetchHandler(createContactHandler({ site: 'home', turnstile: true }))` | `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`, `TURNSTILE_SECRET_KEY` |

Every mount also reads `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` when they're set. A form answers 503 while any of its required variables is missing.

## What a handler checks, in order

1. **Method:** anything but `POST` gets `405` with `Allow: POST`.
2. **Env:** `503` while a required variable is missing; the logs name it.
3. **Rate limit:** `429` after 5 requests from one IP to one form in 10 minutes (key `rl:<form>:<ip>`).
4. **Honeypot:** a filled `website` field gets `200` and nothing is sent, so bots learn nothing.
5. **Turnstile** (when `turnstile: true`): the token comes from `body.turnstileToken`. A missing or rejected token gets `400`; when Cloudflare can't be asked (network error, non-2xx, over 5 seconds) the answer is `502`. Nothing is delivered without `success: true`.
6. **Schema:** `400` with `fieldErrors`.
7. **Delivery:** `200` once Resend accepts; `502` when it fails or takes over 10 seconds. Resend's answer goes to the logs, never to the browser.

The contact email names the site it came from (`Site: <id>`), taken from where the handler is mounted, never from the body. Line breaks in the subject collapse to spaces.

## Rate limit

`createRateLimiter` counts in Upstash Redis over REST (`INCR` and `PEXPIRE … NX` in one pipeline call), so every instance shares one count. When Upstash isn't configured, answers non-2xx, or takes over 1 second, that request is counted in the instance's memory instead: a form never fails or waits on its rate limit, but the in-memory count is per instance, so it is best-effort.

## Turnstile

The sites require it. The blog doesn't yet: it shows no widget until it adopts the shared form after cutover.

## CommonJS

The blog's functions are CommonJS and load this package with `require()`. Every runtime dependency must load with `--no-experimental-require-module`; `dependencies.spec.ts` checks that. The only runtime dependency is `zod`.
