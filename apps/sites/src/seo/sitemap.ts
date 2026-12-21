import { canonicalUrl } from '../sites/urls';
import type { RegistryConfig, SiteId } from '../sites/registry';
import { ROUTES } from '../sites/routes';

const XML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const escapeXml = (value: string) => value.replace(/[&<>"']/g, char => XML_ENTITIES[char]);

/** The site's pages, by the URLs search engines should know them by (the production host). `extraPaths` follow the routes. */
export function sitemapXml(site: SiteId, registry: RegistryConfig, extraPaths: string[] = []): string {
  const urls = [...ROUTES[site], ...extraPaths].map(path => `  <url><loc>${escapeXml(canonicalUrl(site, path, registry))}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
