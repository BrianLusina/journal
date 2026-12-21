import type { FC } from 'react';

/** The closing call to action: the contact page, never an email address. */
export const ContactCta: FC<{ href: string }> = ({ href }) => (
  <section className="max-w-7xl mx-auto px-4 py-16">
    <h2 className="text-3xl font-bold">Get in touch</h2>
    <p className="mt-4 max-w-2xl text-muted-foreground">Have a project in mind, or just want to say hello?</p>
    <a
      href={href}
      className="mt-6 inline-flex items-center rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:opacity-90"
    >
      Contact me
    </a>
  </section>
);
