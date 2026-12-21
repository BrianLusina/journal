import type { FC } from 'react';
import { ThemeToggle } from '../theme/ThemeToggle';
import type { SiteNavLink } from './types';

export type SiteHeaderProps = { links: SiteNavLink[]; current: SiteNavLink['id']; homeHref: string };

/** The header every site shares: the name, links to each site with this one marked, and the theme switch. */
export const SiteHeader: FC<SiteHeaderProps> = ({ links, current, homeHref }) => (
  <header className="border-b border-border bg-background">
    <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
      <a href={homeHref} className="font-serif text-lg font-bold text-foreground">
        Brian Lusina
      </a>
      <div className="flex items-center gap-2 sm:gap-4">
        <nav aria-label="Sites">
          <ul className="flex items-center gap-3 sm:gap-5">
            {links.map((link, index) => (
              <li key={index}>
                <a
                  href={link.href}
                  aria-current={link.id === current ? 'true' : undefined}
                  className="text-sm text-muted-foreground hover:text-foreground aria-[current=true]:font-semibold aria-[current=true]:text-foreground"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeToggle />
      </div>
    </div>
  </header>
);
