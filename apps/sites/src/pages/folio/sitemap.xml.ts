import type { APIRoute } from 'astro';
import { CACHE_TAGS } from '@brianlusina/server';
import { folioDepsFromEnv, loadFolio } from '../../content/folio';
import { registry } from '../../sites/current';
import { sitemapXml } from '../../seo/sitemap';

export const GET: APIRoute = async ({ locals }) => {
  const { projects, degraded } = await loadFolio(folioDepsFromEnv());
  locals.cacheTags = [CACHE_TAGS.projects];
  locals.contentDegraded ||= degraded;
  const xml = sitemapXml(
    'folio',
    registry,
    projects.map(project => `/projects/${encodeURIComponent(project.slug)}`),
  );
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
