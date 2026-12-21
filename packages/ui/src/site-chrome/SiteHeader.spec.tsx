import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { SiteHeader } from './SiteHeader';
import type { SiteNavLink } from './types';

const links: SiteNavLink[] = [
  { id: 'home', label: 'Home', href: 'https://brianlusina.com/' },
  { id: 'folio', label: 'Folio', href: 'https://folio.brianlusina.com/' },
  { id: 'blog', label: 'Blog', href: 'https://blog.brianlusina.com/' },
];

describe('SiteHeader', () => {
  it('marks the current site and links the others', () => {
    render(<SiteHeader links={links} current="folio" homeHref="/" />);

    const nav = screen.getByRole('navigation', { name: 'Sites' });
    const anchors = within(nav).getAllByRole('link');
    expect(anchors.map(a => [a.textContent, a.getAttribute('href')])).toEqual(links.map(l => [l.label, l.href]));
    expect(within(nav).getByRole('link', { name: 'Folio' })).toHaveAttribute('aria-current', 'true');
    expect(within(nav).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(within(nav).getByRole('link', { name: 'Blog' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Brian Lusina' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Toggle theme' })).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
  });

  it('renders links sharing an id without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<SiteHeader links={[links[0], links[0]]} current="home" homeHref="/" />);

      expect(within(screen.getByRole('navigation', { name: 'Sites' })).getAllByRole('link', { name: links[0].label })).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});
