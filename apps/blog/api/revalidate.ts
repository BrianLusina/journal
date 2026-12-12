import { invalidateByTag } from '@vercel/functions';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createRevalidateHandler, toVercelHandler } from '@brianlusina/server';

/**
 * Invalidates the blog's cached API responses by tag when content changes (see "Freshness" in
 * docs/ARCHITECTURE.md). The sites project has its own endpoint: cache tags are per project.
 */
export default function revalidate(request: VercelRequest, response: VercelResponse) {
  const handler = createRevalidateHandler({ secret: process.env.REVALIDATE_SECRET, invalidate: tags => invalidateByTag(tags) });
  return toVercelHandler(handler)(request, response);
}
