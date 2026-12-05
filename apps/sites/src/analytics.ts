import { createAnalytics } from '@brianlusina/analytics';
import type { SiteId } from './sites/registry';

type SiteAnalytics = ReturnType<typeof createAnalytics>;

const instances = new Map<SiteId, SiteAnalytics>();

/**
 * The page's analytics for a site, shared by every island on it: the consent banner grants or
 * revokes the same instance the contact form sends its events through.
 */
export function siteAnalytics(options: { site: SiteId; isProduction: boolean; measurementId: string | undefined }): SiteAnalytics {
  let analytics = instances.get(options.site);
  if (!analytics) {
    analytics = createAnalytics(options);
    instances.set(options.site, analytics);
  }
  return analytics;
}
