import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { SiteFooter } from './SiteFooter';
import type { SiteNavLink } from './types';

const links: SiteNavLink[] = [
  { id: 'home', label: 'Home', href: 'https://brianlusina.com/' },
  { id: 'folio', label: 'Folio', href: 'https://folio.brianlusina.com/' },
  { id: 'blog', label: 'Blog', href: 'https://blog.brianlusina.com/' },
];

describe('SiteFooter', () => {
  it('links privacy, contact and every site, then renders its children', () => {
    render(
      <SiteFooter links={links} current="home" privacyHref="/privacy" contactHref="https://brianlusina.com/contact">
        <button type="button">Cookie settings</button>
      </SiteFooter>,
    );

    const footer = screen.getByRole('contentinfo');
    const nav = within(footer).getByRole('navigation', { name: 'Footer' });
    expect(within(nav).getAllByRole('link').map(a => [a.textContent, a.getAttribute('href')])).toEqual([
      ...links.map(l => [l.label, l.href]),
      ['Privacy', '/privacy'],
      ['Contact', 'https://brianlusina.com/contact'],
    ]);
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'true');
    expect(within(footer).getByRole('button', { name: 'Cookie settings' })).toBeInTheDocument();
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} Brian Lusina`);
  });

  it('renders social links in their own navigation', () => {
    render(
      <SiteFooter
        links={links}
        current="home"
        privacyHref="/privacy"
        contactHref="/contact"
        social={[{ label: 'GitHub', href: 'https://github.com/brianlusina' }]}
      />,
    );

    const nav = screen.getByRole('navigation', { name: 'Social' });
    const link = within(nav).getByRole('link', { name: 'GitHub' });
    expect(link).toHaveAttribute('href', 'https://github.com/brianlusina');
    expect(link).toHaveAttribute('rel', 'me noopener');
  });

  it('renders no social navigation without links', () => {
    render(<SiteFooter links={links} current="home" privacyHref="/privacy" contactHref="/contact" social={[]} />);

    expect(screen.queryByRole('navigation', { name: 'Social' })).not.toBeInTheDocument();
  });

  it('renders nav links sharing an id without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<SiteFooter links={[links[0], links[0]]} current="home" privacyHref="/privacy" contactHref="/contact" />);

      expect(screen.getAllByRole('link', { name: links[0].label })).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });

  it('renders social links sharing an href without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const social = [
        { label: 'GitHub', href: 'https://github.com/x' },
        { label: 'GitHub again', href: 'https://github.com/x' },
      ];
      render(<SiteFooter links={links} current="home" privacyHref="/privacy" contactHref="/contact" social={social} />);

      expect(within(screen.getByRole('navigation', { name: 'Social' })).getAllByRole('link')).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});
