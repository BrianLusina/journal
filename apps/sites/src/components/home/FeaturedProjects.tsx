import type { FC } from 'react';
import type { UnifiedProject } from '@brianlusina/cms/projects';

type Props = { projects: UnifiedProject[]; projectHref: (slug: string) => string; allHref: string };

/** The featured projects, each linking to its page on folio. */
export const FeaturedProjects: FC<Props> = ({ projects, projectHref, allHref }) => {
  if (projects.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <h2 className="text-3xl font-bold">Featured projects</h2>
      <ul className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {projects.map(project => (
          <li key={project.id} className="flex flex-col rounded-3xl border border-border p-6">
            <h3 className="text-xl font-semibold">
              <a href={projectHref(project.slug)} className="hover:text-primary">
                {project.title}
              </a>
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              <span>{project.status}</span> · <span>{project.year}</span>
            </p>
            <p className="mt-3">{project.tagline}</p>
            <ul aria-label="Stack" className="mt-4 flex flex-wrap gap-2">
              {project.stack.map(item => (
                <li key={item} className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                  {item}
                </li>
              ))}
            </ul>
            {project.links.repo && (
              <a
                href={project.links.repo}
                className="mt-4 text-sm underline underline-offset-4 hover:text-primary"
              >
                Source
              </a>
            )}
          </li>
        ))}
      </ul>
      <a href={allHref} className="mt-8 inline-block underline underline-offset-4 hover:text-primary">
        View all projects
      </a>
    </section>
  );
};
