import type { FC, ReactNode } from 'react';
import type { SiteNavLink } from './types';

export type SiteFooterProps = {
  links: SiteNavLink[];
  current: SiteNavLink['id'];
  privacyHref: string;
  contactHref: string;
  /** Profile links (https only, from the CMS), in their own navigation. */
  social?: { label: string; href: string }[];
  /** Rendered after the links, as for the cookie settings button. */
  children?: ReactNode;
};

const linkClass =
  'text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline aria-[current=true]:text-foreground';

/** The footer every site shares: the sites, the privacy page and contact, then the copyright. */
export const SiteFooter: FC<SiteFooterProps> = ({ links, current, privacyHref, contactHref, social = [], children }) => (
  <footer className="mt-16 border-t border-border bg-background">
    <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8">
      <nav aria-label="Footer">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {links.map((link, index) => (
            <li key={index}>
              <a href={link.href} aria-current={link.id === current ? 'true' : undefined} className={linkClass}>
                {link.label}
              </a>
            </li>
          ))}
          <li>
            <a href={privacyHref} className={linkClass}>
              Privacy
            </a>
          </li>
          <li>
            <a href={contactHref} className={linkClass}>
              Contact
            </a>
          </li>
        </ul>
      </nav>
      {social.length > 0 && (
        <nav aria-label="Social">
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {social.map((link, index) => (
              <li key={index}>
                <a href={link.href} rel="me noopener" className={linkClass}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {children}
      <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} {current} has been built with ❤️ and care and tonnes of patience :)</p>
    </div>
  </footer>
);
