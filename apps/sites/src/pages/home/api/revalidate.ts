import type { APIRoute } from 'astro';
import { invalidateByTag } from '@vercel/functions';
import { createRevalidateHandler, postDeployHook, toFetchHandler } from '@brianlusina/server';

// Invalidates this project's cached pages by tag when content changes, and redeploys for a GitHub
// push, whose projects are snapshotted at build time (see "Freshness" in docs/ARCHITECTURE.md).
// Cache tags are scoped to one Vercel project, so the blog has its own.
// Read per request: the secret and the deploy hook differ per environment.
export const POST: APIRoute = ({ request, clientAddress }) => {
  const hook = process.env.SITES_DEPLOY_HOOK_URL;
  return toFetchHandler(
    createRevalidateHandler({
      secret: process.env.REVALIDATE_SECRET,
      invalidate: tags => invalidateByTag(tags),
      redeploy: hook ? () => postDeployHook(hook) : undefined,
    }),
  )(request, clientAddress);
};

// Every other method gets the handler's 405; without this, Astro answers them with a 404.
export const ALL: APIRoute = POST;
