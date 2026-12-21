import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { FormRequest, FormResponse } from '../forms/handler';

/** The cache tags pages are served with, and that a content change invalidates. */
export const CACHE_TAGS = {
  posts: 'posts',
  projects: 'projects',
  profile: 'profile',
  experience: 'experience',
  siteSettings: 'site-settings',
} as const;

const payloadSchema = z.union([
  z.object({
    source: z.enum(['sanity', 'contentful']),
    type: z.string().min(1).max(100),
  }),
  z.object({ source: z.literal('github'), repo: z.string().regex(/^[A-Za-z0-9._-]{1,100}$/) }),
]);

/** What a CMS webhook (Sanity, Contentful) or the portfolio workflow (GitHub) sends. */
export type RevalidatePayload = z.infer<typeof payloadSchema>;

const POST_TYPES: Record<'sanity' | 'contentful', string[]> = {
  sanity: ['blogPost', 'author', 'tag'],
  // A post embeds its authors' Person fields.
  contentful: ['blogPost', 'person'],
};

/** The tags a change invalidates; none for a document type no page shows. */
export function cacheTagsFor(payload: RevalidatePayload): string[] {
  if (payload.source === 'github') return [CACHE_TAGS.projects];
  if (POST_TYPES[payload.source].includes(payload.type)) return [CACHE_TAGS.posts];
  if (payload.source === 'sanity' && payload.type === 'project') return [CACHE_TAGS.projects];
  if (payload.source === 'sanity' && payload.type === 'profile') return [CACHE_TAGS.profile];
  if (payload.source === 'sanity' && payload.type === 'experience') return [CACHE_TAGS.experience];
  if (payload.source === 'sanity' && payload.type === 'siteSettings') return [CACHE_TAGS.siteSettings];
  return [];
}

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Whether `authorization` is exactly `Bearer <secret>`, compared in constant time. */
function authorised(authorization: string | undefined, secret: string): boolean {
  return timingSafeEqual(digest(authorization ?? ''), digest(`Bearer ${secret}`));
}

const NO_STORE = { 'Cache-Control': 'private, no-store' };
const answer = (status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): FormResponse => ({
  status,
  body,
  headers: { ...NO_STORE, ...headers },
});

/**
 * Invalidates the cache tags a content change touches. Closed (503) until `secret` is set, and
 * answers only `Authorization: Bearer <secret>`.
 */
export function createRevalidateHandler(options: {
  secret: string | undefined;
  invalidate: (tags: string[]) => Promise<void>;
}): (request: FormRequest) => Promise<FormResponse> {
  return async request => {
    if (request.method !== 'POST') return answer(405, { error: 'Method not allowed' }, { Allow: 'POST' });
    const { secret } = options;
    if (!secret) return answer(503, { error: 'Revalidation is not configured' });
    if (!authorised(request.authorization, secret)) return answer(401, { error: 'Unauthorized' });

    const parsed = payloadSchema.safeParse(request.body);
    if (!parsed.success) return answer(400, { error: 'Invalid payload' });

    const tags = cacheTagsFor(parsed.data);
    if (tags.length) {
      try {
        await options.invalidate(tags);
      } catch (error) {
        console.error('Revalidation failed', tags, error);
        return answer(502, { error: 'Unable to revalidate' });
      }
    }
    console.info('Revalidated', parsed.data.source, tags);
    return answer(200, { revalidated: tags });
  };
}
