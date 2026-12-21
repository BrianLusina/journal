// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { ProjectDetail } from './ProjectDetail';

const project = (over: Partial<UnifiedProject> = {}): UnifiedProject =>
  ({
    id: 'github:journal',
    source: 'github',
    slug: 'journal',
    title: 'Journal',
    tagline: 'A monorepo',
    summary: '',
    bodyHtml: '<p>The write-up.</p>',
    kind: 'oss',
    status: 'wip',
    stack: ['TypeScript', 'Astro'],
    year: 2024,
    lastReviewed: '2024-01-01',
    updatedAt: '2024-01-01T00:00:00Z',
    links: { live: 'https://live.example', docs: 'https://docs.example', repo: 'https://github.com/x/journal' },
    repo: { stars: 42, archived: true },
    ...over,
  }) as UnifiedProject;

describe('ProjectDetail', () => {
  it('shows the write-up, stack, labels and links', () => {
    render(<ProjectDetail project={project()} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Journal' })).toBeInTheDocument();
    expect(screen.getByText('A monorepo')).toBeInTheDocument();
    expect(screen.getByText('Open source · In progress · 2024')).toBeInTheDocument();
    expect(screen.getByText('The write-up.')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Stack' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Live site' })).toHaveAttribute('href', 'https://live.example');
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', 'https://docs.example');
    expect(screen.getByRole('link', { name: 'Source code' })).toHaveAttribute('href', 'https://github.com/x/journal');
    expect(screen.getByText(/42 stars/)).toBeInTheDocument();
    expect(screen.getByText(/· Archived/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All projects' })).toHaveAttribute('href', '/');
  });

  it('shows no repo link, stars or archived marker for a private project', () => {
    render(<ProjectDetail project={project({ links: { live: 'https://live.example' }, repo: undefined })} />);

    expect(screen.queryByRole('link', { name: /source/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/star/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Archived/)).not.toBeInTheDocument();
  });

  it('shows no links list when there are no links', () => {
    render(<ProjectDetail project={project({ links: {}, repo: undefined })} />);

    expect(screen.queryByRole('list', { name: 'Links' })).not.toBeInTheDocument();
  });

  it('renders the cover with its alt text', () => {
    const cover = { id: 'c', alt: 'A screenshot', width: 800, height: 400, locator: { kind: 'cloudinary', cloudName: 'c', publicId: 'p' } };
    render(<ProjectDetail project={project({ cover } as Partial<UnifiedProject>)} />);

    const img = screen.getByRole('img', { name: 'A screenshot' });
    expect(img).toHaveAttribute('width', '800');
    expect(img).toHaveAttribute('height', '400');
  });

  it('renders no image without a cover', () => {
    render(<ProjectDetail project={project()} />);

    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
