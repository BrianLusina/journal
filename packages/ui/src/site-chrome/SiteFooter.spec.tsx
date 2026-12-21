import { render, screen, within } from '@testing-library/react';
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
});
