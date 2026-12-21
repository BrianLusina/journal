export type SiteKey = 'home' | 'folio';

export type SocialLink = { label: string; href: string };

export type Profile = {
  name: string;
  headline: string;
  shortBio: string;
  location?: string;
  availability?: string;
  workingWith: string[];
  socialLinks: SocialLink[];
};

/** Dates are `YYYY-MM-DD`. */
export type ExperienceEntry = {
  id: string;
  kind: 'role' | 'education' | 'certification';
  title: string;
  organisation: string;
  start: string;
  end?: string;
  location?: string;
  summary?: string;
  highlights: string[];
  stack: string[];
  url?: string;
};

export type SiteNav = { site: 'home' | 'folio' | 'blog'; label: string }[];

export type SiteSettings = {
  featuredPosts: number;
  featuredProjects: number;
  hero: { headline?: string; intro?: string };
  nav: SiteNav;
  description?: string;
};

export const SITE_DEFAULTS = { featuredPosts: 5, featuredProjects: 6 } as const;
