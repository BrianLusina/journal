import { createAnalytics } from '@journal/analytics';
import { siteAnalytics } from './analytics';

vi.mock('@journal/analytics', () => ({ createAnalytics: vi.fn(() => ({})) }));

describe('siteAnalytics', () => {
  it('returns one instance per site', () => {
    const options = { isProduction: true, measurementId: 'G-TEST' };

    const first = siteAnalytics({ site: 'home', ...options });
    const second = siteAnalytics({ site: 'home', ...options });
    siteAnalytics({ site: 'folio', ...options });

    expect(first).toBe(second);
    expect(createAnalytics).toHaveBeenCalledTimes(2);
    expect(createAnalytics).toHaveBeenCalledWith({ site: 'home', ...options });
  });
});
