/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** The site this request is served as, set by the middleware for every site page. */
    site?: {
      id: import('./sites/registry').SiteId;
      env: import('./sites/registry').EnvName | 'preview';
      via: 'host' | 'override';
    };
    /** Set by the middleware before it rewrites, so it lets the rewritten request through. */
    rewritten?: boolean;
    /** Set by Site.astro when a flag provider was skipped, so the page isn't edge-cached. */
    flagsDegraded?: boolean;
    /** Set by Site.astro when a content source failed, so the page isn't edge-cached while it is incomplete. */
    contentDegraded?: boolean;
    /** The cache tags (CACHE_TAGS in @brianlusina/server) of the content a page shows, sent on cached responses. */
    cacheTags?: string[];
  }
}

interface ImportMetaEnv {
  /** The GA4 measurement ID; GA only loads in production, after consent. */
  readonly PUBLIC_GA_MEASUREMENT_ID?: string;
  /** Cloudflare Turnstile's public site key for the contact form. The secret is TURNSTILE_SECRET_KEY. */
  readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
  /** The Sentry project's DSN, public by design. Unset (locally, in tests and CI builds), Sentry stays off. */
  readonly PUBLIC_SENTRY_DSN?: string;
}
