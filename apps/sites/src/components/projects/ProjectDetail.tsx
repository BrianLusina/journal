import type { FC } from 'react';
import { ChipList } from '@brianlusina/ui';
import { imageUrl } from '@brianlusina/media';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { KIND_LABEL, STATUS_LABEL } from '../../projects/labels';

const linkClass = 'underline underline-offset-4 hover:text-primary';

/** A project's page: write-up, stack, status, links and cover. Private projects show no repo metadata. */
export const ProjectDetail: FC<{ project: UnifiedProject }> = ({ project }) => {
  const { links, repo, cover } = project;
  const hasLinks = Boolean(links.live || links.docs || links.repo);

  return (
    <article className="max-w-3xl mx-auto px-4 py-24">
      <h1 className="text-4xl font-bold">{project.title}</h1>
      <p className="mt-2 text-lg">{project.tagline}</p>
      <p className="mt-2 text-sm text-muted-foreground">
        {KIND_LABEL[project.kind]} · {STATUS_LABEL[project.status]} · {project.year}
      </p>
      {cover && (
        <img
          src={imageUrl(cover, { width: 1200 })}
          alt={cover.alt}
          width={cover.width}
          height={cover.height}
          className="mt-6 h-auto w-full rounded-3xl"
        />
      )}
      <ChipList label="Stack" items={project.stack} size="sm" className="mt-6" />
      {hasLinks && (
        <ul aria-label="Links" className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
          {links.live && (
            <li>
              <a href={links.live} className={linkClass}>
                Live site
              </a>
            </li>
          )}
          {links.docs && (
            <li>
              <a href={links.docs} className={linkClass}>
                Documentation
              </a>
            </li>
          )}
          {links.repo && (
            <li>
              <a href={links.repo} className={linkClass}>
                Source code
              </a>
              {repo && (
                <span className="ml-2 text-sm text-muted-foreground">
                  {repo.stars} {repo.stars === 1 ? 'star' : 'stars'}
                  {repo.archived && ' · Archived'}
                </span>
              )}
            </li>
          )}
        </ul>
      )}
      <div
        className="prose prose-neutral dark:prose-invert max-w-none mt-8 prose-code:before:content-none prose-code:after:content-none"
        dangerouslySetInnerHTML={{ __html: project.bodyHtml }}
      />
      <p className="mt-12">
        <a href="/" className={linkClass}>
          All projects
        </a>
      </p>
    </article>
  );
};
