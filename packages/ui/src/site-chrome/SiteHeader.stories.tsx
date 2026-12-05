import { Meta, StoryFn } from '@storybook/react';
import { SiteHeader } from './SiteHeader';
import type { SiteNavLink } from './types';

const links: SiteNavLink[] = [
  { id: 'home', label: 'Home', href: '#home' },
  { id: 'folio', label: 'Folio', href: '#folio' },
  { id: 'blog', label: 'Blog', href: '#blog' },
];

export default {
  title: 'Site chrome/SiteHeader',
  component: SiteHeader,
} as Meta<typeof SiteHeader>;

export const OnHome: StoryFn<typeof SiteHeader> = () => <SiteHeader links={links} current="home" homeHref="#home" />;
export const OnFolio: StoryFn<typeof SiteHeader> = () => <SiteHeader links={links} current="folio" homeHref="#home" />;
