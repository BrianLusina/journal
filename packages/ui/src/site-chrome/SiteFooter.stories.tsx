import { Meta, StoryFn } from '@storybook/react';
import { CookieSettingsButton } from './CookieSettingsButton';
import { SiteFooter } from './SiteFooter';
import type { SiteNavLink } from './types';

const links: SiteNavLink[] = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'folio', label: 'Folio', href: '#folio' },
  { id: 'blog', label: 'Blog', href: '#blog' },
];

export default {
  title: 'Site chrome/SiteFooter',
  component: SiteFooter,
} as Meta<typeof SiteFooter>;

export const Default: StoryFn<typeof SiteFooter> = () => (
  <SiteFooter links={links} current="home" privacyHref="#privacy" contactHref="#contact" />
);

export const WithCookieSettings: StoryFn<typeof SiteFooter> = () => (
  <SiteFooter links={links} current="home" privacyHref="#privacy" contactHref="#contact">
    <CookieSettingsButton />
  </SiteFooter>
);

export const WithSocialLinks: StoryFn<typeof SiteFooter> = () => (
  <SiteFooter
    links={links}
    current="home"
    privacyHref="#privacy"
    contactHref="#contact"
    social={[
      { label: 'GitHub', href: 'https://github.com/brianlusina' },
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/brianlusina' },
    ]}
  />
);
