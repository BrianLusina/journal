import { querySanity } from '../sanity/client';
import { getExperience, getProfile, getSiteSettings } from './source';

vi.mock('../sanity/client', () => ({ querySanity: vi.fn() }));
const query = vi.mocked(querySanity);

beforeEach(() => query.mockReset());

describe('getSiteSettings', () => {
  it('sends the site as a parameter and maps the result', async () => {
    query.mockResolvedValue({ featuredPosts: 3, featuredProjects: null, hero: null, nav: null, description: 'd' });
    const result = await getSiteSettings('folio');

    expect(query).toHaveBeenCalledWith(expect.stringContaining('_type == "siteSettings" && site == $site'), {
      site: 'folio',
    });
    expect(result).toMatchObject({ featuredPosts: 3, featuredProjects: 6, description: 'd' });
  });

  it('gives the defaults when there is no document', async () => {
    query.mockResolvedValue(null);
    expect(await getSiteSettings('home')).toEqual({ featuredPosts: 5, featuredProjects: 6, hero: {}, nav: [] });
  });
});

describe('getProfile', () => {
  it('asks for the newest profile', async () => {
    query.mockResolvedValue({ name: 'B', headline: 'H', shortBio: 'S' });
    const result = await getProfile();

    expect(query.mock.calls[0][0]).toContain('*[_type == "profile"] | order(_updatedAt desc)[0]');
    expect(result?.name).toBe('B');
  });

  it('is null when there is no profile', async () => {
    query.mockResolvedValue(null);
    expect(await getProfile()).toBeNull();
  });
});

describe('getExperience', () => {
  it('orders by start descending', async () => {
    query.mockResolvedValue([{ _id: 'e', kind: 'role', title: 't', organisation: 'o', start: '2020-01-01' }]);
    const result = await getExperience();

    expect(query.mock.calls[0][0]).toContain('*[_type == "experience"] | order(start desc)');
    expect(result.map(entry => entry.id)).toEqual(['e']);
  });
});
