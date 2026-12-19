import { SITE_DEFAULTS, type Profile, type SiteSettings } from '@brianlusina/cms/site';
import { loadChrome } from './chrome';
import { CONTENT_TIMEOUT_MS } from './timeout';

const settings: SiteSettings = {
  ...SITE_DEFAULTS,
  hero: {},
  nav: [{ site: 'blog', label: 'Writing' }],
  description: 'About Brian',
};
const profile = { socialLinks: [{ label: 'GitHub', href: 'https://github.com/brianlusina' }] } as Profile;

describe('loadChrome', () => {
  it('returns defaults without Sanity, not degraded', async () => {
    const getSiteSettings = vi.fn();
    const getProfile = vi.fn();

    const chrome = await loadChrome('home', { configured: () => false, getSiteSettings, getProfile });

    expect(chrome).toEqual({ settings: { ...SITE_DEFAULTS, hero: {}, nav: [] }, social: [], degraded: false });
    expect(getSiteSettings).not.toHaveBeenCalled();
    expect(getProfile).not.toHaveBeenCalled();
  });

  it("returns settings and the profile's social links", async () => {
    const getSiteSettings = vi.fn().mockResolvedValue(settings);

    const chrome = await loadChrome('folio', { configured: () => true, getSiteSettings, getProfile: async () => profile });

    expect(getSiteSettings).toHaveBeenCalledWith('folio');
    expect(chrome).toEqual({ settings, social: profile.socialLinks, degraded: false });
  });

  it('returns no social links without a profile', async () => {
    const chrome = await loadChrome('home', { configured: () => true, getSiteSettings: async () => settings, getProfile: async () => null });

    expect(chrome).toEqual({ settings, social: [], degraded: false });
  });

  it('returns defaults and is degraded when a read rejects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const chrome = await loadChrome('home', {
      configured: () => true,
      getSiteSettings: async () => settings,
      getProfile: async () => {
        throw new Error('sanity down');
      },
    });

    expect(chrome).toEqual({ settings: { ...SITE_DEFAULTS, hero: {}, nav: [] }, social: [], degraded: true });
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it('falls back to defaults and is degraded when a read exceeds the budget', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const pending = loadChrome('home', { configured: () => true, getSiteSettings: () => new Promise<never>(() => {}), getProfile: async () => profile });
      await vi.advanceTimersByTimeAsync(CONTENT_TIMEOUT_MS);

      await expect(pending).resolves.toEqual({ settings: { ...SITE_DEFAULTS, hero: {}, nav: [] }, social: [], degraded: true });
    } finally {
      error.mockRestore();
      vi.useRealTimers();
    }
  });
});
