import type { FC } from 'react';

/** The 404 page every site shares. */
export const NotFound: FC<{ homeHref: string }> = ({ homeHref }) => (
  <main className="mx-auto flex max-w-5xl flex-col items-start gap-4 px-4 py-24">
    <h1 className="font-serif text-3xl font-bold text-foreground">Page not found</h1>
    <p className="text-muted-foreground">That page doesn&apos;t exist, or it has moved.</p>
    <a href={homeHref} className="text-primary underline underline-offset-4 hover:no-underline">
      Go to the home page
    </a>
  </main>
);
