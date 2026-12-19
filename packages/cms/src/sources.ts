import type { CMSAdapter } from './adapter';
import { isContentfulConfigured } from './contentful/client';
import { contentfulSource } from './contentful/source';
import { isNotionConfigured } from './notion/client';
import { notionSource } from './notion/source';
import { isSanityConfigured } from './sanity/client';
import { sanitySource } from './sanity/source';

/** The post sources whose credentials are set, in notion, contentful, sanity order. */
export function postSourcesFromEnv(): CMSAdapter[] {
  const sources: CMSAdapter[] = [];
  if (isNotionConfigured()) sources.push(notionSource);
  if (isContentfulConfigured()) sources.push(contentfulSource);
  if (isSanityConfigured()) sources.push(sanitySource);
  return sources;
}
