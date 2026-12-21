import type { SiteNav } from '@brianlusina/cms/site';
import type { SiteNavLink } from '@brianlusina/ui';
import type { EnvName, RegistryConfig } from './registry';
import { siteUrl } from './urls';

type From = { env: EnvName | 'preview'; origin: string };

const LINKS: Pick<SiteNavLink, 'id' | 'label'>[] = [
  { id: 'home', label: 'Home' },
  { id: 'folio', label: 'Folio' },
  { id: 'blog', label: 'Blog' },
];

/**
 * The header and footer links to each site, in the environment this page is served in. A non-empty
 * `nav` (Site settings) picks, orders and labels the sites; hrefs always come from the registry.
 */
export function siteLinks(from: From, registry: RegistryConfig, nav: SiteNav = []): SiteNavLink[] {
  const links = nav.length ? nav.map(({ site, label }) => ({ id: site, label })) : LINKS;
  return links.map(link => ({ ...link, href: siteUrl(link.id, '/', from, registry) }));
}

/** The contact page, which only home serves. */
export function contactUrl(from: From, registry: RegistryConfig): string {
  return siteUrl('home', '/contact', from, registry);
}
