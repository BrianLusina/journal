import type { FC } from 'react';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { ProjectCard } from '../projects/ProjectCard';

type Props = { projects: UnifiedProject[]; projectHref: (slug: string) => string; allHref: string };

/** The featured projects, each linking to its page on folio. */
export const FeaturedProjects: FC<Props> = ({ projects, projectHref, allHref }) => {
  if (projects.length === 0) return null;

  return (
    <section className="max-w-7xl mx-auto px-4 py-16">
      <h2 className="text-3xl font-bold">Featured projects</h2>
      <ul className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {projects.map(project => (
          <ProjectCard key={project.id} project={project} href={projectHref(project.slug)} headingLevel={3} />
        ))}
      </ul>
      <a href={allHref} className="mt-8 inline-block underline underline-offset-4 hover:text-primary">
        View all projects
      </a>
    </section>
  );
};
