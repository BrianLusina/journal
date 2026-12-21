// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { ProjectCard } from './ProjectCard';

const project = (over: Partial<UnifiedProject> = {}): UnifiedProject =>
  ({
    id: 'github:journal',
    source: 'github',
    slug: 'journal',
    title: 'Journal',
    tagline: 'A monorepo',
    summary: '',
    kind: 'oss',
    status: 'wip',
    stack: ['TypeScript'],
    year: 2024,
    lastReviewed: '2024-01-01',
    updatedAt: '2024-01-01T00:00:00Z',
    links: { repo: 'https://github.com/x/journal' },
    ...over,
  }) as UnifiedProject;

const renderCard = (p: UnifiedProject, headingLevel: 2 | 3 = 2) =>
  render(
    <ul>
      <ProjectCard project={p} href="/projects/journal" headingLevel={headingLevel} />
    </ul>,
  );

describe('ProjectCard', () => {
  it('shows the status label, not its value', () => {
    renderCard(project());

    expect(screen.getByText('In progress')).toBeInTheDocument();
    expect(screen.queryByText('wip')).not.toBeInTheDocument();
  });

  it('names each source link by its project', () => {
    renderCard(project());

    expect(screen.getByRole('link', { name: 'Source code of Journal' })).toHaveAttribute(
      'href',
      'https://github.com/x/journal',
    );
  });

  it('shows no source link without a public repo', () => {
    renderCard(project({ links: {} }));

    expect(screen.queryByRole('link', { name: /source/i })).not.toBeInTheDocument();
  });

  it('uses the heading level it is given', () => {
    renderCard(project(), 3);

    const heading = screen.getByRole('heading', { level: 3, name: 'Journal' });
    expect(heading.querySelector('a')).toHaveAttribute('href', '/projects/journal');
  });
});
