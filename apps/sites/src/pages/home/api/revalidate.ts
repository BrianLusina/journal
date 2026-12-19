import type { APIRoute } from 'astro';
import { invalidateByTag } from '@vercel/functions';
import { createRevalidateHandler, toFetchHandler } from '@brianlusina/server';

// Invalidates this project's cached pages by tag when content changes (see "Freshness" in
// docs/ARCHITECTURE.md). Cache tags are scoped to one Vercel project, so the blog has its own.
// Read per request: the secret differs per environment.
export const POST: APIRoute = ({ request, clientAddress }) =>
  toFetchHandler(createRevalidateHandler({ secret: process.env.REVALIDATE_SECRET, invalidate: tags => invalidateByTag(tags) }))(
    request,
    clientAddress,
  );

// Every other method gets the handler's 405; without this, Astro answers them with a 404.
export const ALL: APIRoute = POST;
