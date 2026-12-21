import { getProfile, getSiteSettings, SITE_DEFAULTS, type SiteKey, type SiteSettings, type SocialLink } from '@brianlusina/cms/site';
import { isSanityConfigured } from '@brianlusina/cms/server';
import { CONTENT_TIMEOUT_MS, withTimeout } from './timeout';

type Deps = {
  configured: () => boolean;
  getSiteSettings: typeof getSiteSettings;
  getProfile: typeof getProfile;
};

const defaults = (): SiteSettings => ({ ...SITE_DEFAULTS, hero: {}, nav: [] });

/**
 * What the header and footer take from Sanity: the Site settings' links and description, and the
 * Profile's social links. Without Sanity, or when a read fails, the defaults; a failed read is
 * `degraded`, so the page isn't cached with them.
 */
export async function loadChrome(
  site: SiteKey,
  deps: Deps = { configured: isSanityConfigured, getSiteSettings, getProfile },
): Promise<{ settings: SiteSettings; social: SocialLink[]; degraded: boolean }> {
  if (!deps.configured()) return { settings: defaults(), social: [], degraded: false };
  try {
    const [settings, profile] = await Promise.all([
      withTimeout(deps.getSiteSettings(site), CONTENT_TIMEOUT_MS, 'Site settings read'),
      withTimeout(deps.getProfile(), CONTENT_TIMEOUT_MS, 'Profile read'),
    ]);
    return { settings, social: profile?.socialLinks ?? [], degraded: false };
  } catch (error) {
    console.error('Site chrome: Sanity read failed', error);
    return { settings: defaults(), social: [], degraded: true };
  }
}
