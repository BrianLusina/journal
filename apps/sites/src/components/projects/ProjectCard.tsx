import type { FC } from 'react';
import { ChipList } from '@brianlusina/ui';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { STATUS_LABEL } from '../../projects/labels';

type Props = { project: UnifiedProject; href: string; headingLevel: 2 | 3 };

/** A project summary card: title linking to its page, status, tagline, stack and source. */
export const ProjectCard: FC<Props> = ({ project, href, headingLevel }) => {
  const Heading = `h${headingLevel}` as const;

  return (
    <li className="flex flex-col rounded-3xl border border-border p-6">
      <Heading className="text-xl font-semibold">
        <a href={href} className="hover:text-primary">
          {project.title}
        </a>
      </Heading>
      <p className="mt-1 text-sm text-muted-foreground">
        <span>{STATUS_LABEL[project.status]}</span> · <span>{project.year}</span>
      </p>
      <p className="mt-3">{project.tagline}</p>
      <ChipList label="Stack" items={project.stack} className="mt-4" />
      {project.links.repo && (
        <a href={project.links.repo} className="mt-4 text-sm underline underline-offset-4 hover:text-primary">
          Source<span className="sr-only"> code of {project.title}</span>
        </a>
      )}
    </li>
  );
};
