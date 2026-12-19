import { toExperience, toProfile, toSiteSettings } from './map';
import type { SanityExperience, SanityProfile, SanitySiteSettings } from './projection';

const profile = (over: Partial<SanityProfile> = {}): SanityProfile => ({
  name: 'Brian',
  headline: 'Engineer',
  shortBio: 'Bio',
  location: null,
  availability: null,
  workingWith: null,
  socialLinks: null,
  ...over,
});

const experience = (over: Partial<SanityExperience> = {}): SanityExperience => ({
  _id: 'e1',
  kind: 'role',
  title: 'Engineer',
  organisation: 'Acme',
  start: '2020-01-01',
  end: null,
  location: null,
  summary: null,
  highlights: null,
  stack: null,
  url: null,
  ...over,
});

const settings = (over: Partial<SanitySiteSettings> = {}): SanitySiteSettings => ({
  featuredPosts: null,
  featuredProjects: null,
  hero: null,
  nav: null,
  description: null,
  ...over,
});

describe('toProfile', () => {
  it('drops social links that are not https', () => {
    const result = toProfile(
      profile({
        socialLinks: [
          { label: 'XSS', url: 'javascript:alert(1)' },
          { label: 'Plain', url: 'http://x' },
          { label: 'Broken', url: 'not a url' },
          { label: 'GitHub', url: 'https://github.com/BrianLusina' },
        ],
      }),
    );
    expect(result?.socialLinks).toEqual([{ label: 'GitHub', href: 'https://github.com/BrianLusina' }]);
  });

  it('returns null for a profile without a name or headline', () => {
    expect(toProfile(profile({ name: null }))).toBeNull();
    expect(toProfile(profile({ headline: null }))).toBeNull();
    expect(toProfile(null)).toBeNull();
  });

  it('turns null optional fields into undefined or empty arrays', () => {
    const result = toProfile(profile({ workingWith: ['Go', null] }));
    expect(result).toEqual({
      name: 'Brian',
      headline: 'Engineer',
      shortBio: 'Bio',
      location: undefined,
      availability: undefined,
      workingWith: ['Go'],
      socialLinks: [],
    });
  });
});

describe('toExperience', () => {
  it('leaves out experience entries missing a required field', () => {
    const result = toExperience([
      experience({ _id: 'ok' }),
      experience({ _id: 'a', kind: null }),
      experience({ _id: 'b', title: null }),
      experience({ _id: 'c', organisation: null }),
      experience({ _id: 'd', start: null }),
      experience({ _id: 'e', kind: 'hobby' }),
    ]);
    expect(result.map(entry => entry.id)).toEqual(['ok']);
  });

  it('drops a url that is not https', () => {
    const urls = ['javascript:alert(1)', 'http://x', 'not a url', 'https://acme.example/'].map(url => toExperience([experience({ url })])[0].url);

    expect(urls).toEqual([undefined, undefined, undefined, 'https://acme.example/']);
  });

  it('turns null optional fields into undefined or empty arrays', () => {
    expect(toExperience([experience()])).toEqual([
      {
        id: 'e1',
        kind: 'role',
        title: 'Engineer',
        organisation: 'Acme',
        start: '2020-01-01',
        end: undefined,
        location: undefined,
        summary: undefined,
        highlights: [],
        stack: [],
        url: undefined,
      },
    ]);
  });
});

describe('toSiteSettings', () => {
  it.each([-1, 2.5, 100, null])('uses the default count for %s', value => {
    const result = toSiteSettings(settings({ featuredPosts: value, featuredProjects: value }));
    expect(result.featuredPosts).toBe(5);
    expect(result.featuredProjects).toBe(6);
  });

  it('keeps 0 and 12', () => {
    const result = toSiteSettings(settings({ featuredPosts: 0, featuredProjects: 12 }));
    expect(result.featuredPosts).toBe(0);
    expect(result.featuredProjects).toBe(12);
  });

  it('drops nav entries for an unknown site', () => {
    const result = toSiteSettings(
      settings({
        nav: [
          { site: 'home', label: 'Home' },
          { site: 'shop', label: 'Shop' },
          { site: 'blog', label: null },
          { site: 'blog', label: 'Blog' },
        ],
      }),
    );
    expect(result.nav).toEqual([
      { site: 'home', label: 'Home' },
      { site: 'blog', label: 'Blog' },
    ]);
  });

  it('turns null optional fields into undefined or empty values', () => {
    expect(toSiteSettings(settings())).toEqual({
      featuredPosts: 5,
      featuredProjects: 6,
      hero: {},
      nav: [],
      description: undefined,
    });
  });
});
