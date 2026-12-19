import type { FC } from 'react';

type Props = {
  name: string;
  headline?: string;
  intro?: string;
  workingWith: string[];
  projectsHref: string;
  blogHref: string;
};

const button = 'inline-flex items-center rounded-full px-6 py-3 text-sm font-medium transition-colors';

/** The page's h1 and the two ways onward: the projects on folio and the blog. */
export const Hero: FC<Props> = ({ name, headline, intro, workingWith, projectsHref, blogHref }) => (
  <section className="max-w-7xl mx-auto px-4 pt-24 pb-16">
    <h1 className="text-5xl md:text-6xl font-bold">{name}</h1>
    {headline && <p className="mt-4 text-xl md:text-2xl text-foreground">{headline}</p>}
    {intro && <p className="mt-4 max-w-2xl text-muted-foreground">{intro}</p>}
    <div className="mt-8 flex flex-wrap gap-4">
      <a href={projectsHref} className={`${button} bg-primary text-primary-foreground hover:opacity-90`}>
        View projects
      </a>
      <a href={blogHref} className={`${button} border border-border text-foreground hover:bg-muted`}>
        Read the blog
      </a>
    </div>
    {workingWith.length > 0 && (
      <ul aria-label="Working with" className="mt-8 flex flex-wrap gap-2">
        {workingWith.map(item => (
          <li key={item} className="rounded-full bg-muted px-3 py-1 text-sm text-muted-foreground">
            {item}
          </li>
        ))}
      </ul>
    )}
  </section>
);
