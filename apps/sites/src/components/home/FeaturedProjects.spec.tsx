// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import type { UnifiedProject } from '@brianlusina/cms/projects';
import { FeaturedProjects } from './FeaturedProjects';

const project = (over: Partial<UnifiedProject> = {}): UnifiedProject =>
  ({
    id: `github:${over.slug ?? 'alpha'}`,
    source: 'github',
    slug: 'alpha',
    title: 'Alpha',
    tagline: 'The first one',
    summary: '',
    kind: 'oss',
    status: 'live',
    stack: ['Rust', 'WASM'],
    year: 2024,
    lastReviewed: '2024-01-01',
    updatedAt: '2024-01-01T00:00:00Z',
    links: {},
    ...over,
  }) as UnifiedProject;

const props = { projectHref: (slug: string) => `https://folio.example.com/projects/${slug}`, allHref: 'https://folio.example.com/' };

describe('FeaturedProjects', () => {
  it('shows title, tagline, stack, status and year', () => {
    render(<FeaturedProjects projects={[project()]} {...props} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Featured projects' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Alpha' })).toBeInTheDocument();
    expect(screen.getByText('The first one')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('2024')).toBeInTheDocument();
    const stack = screen.getByRole('list', { name: 'Stack' });
    expect(within(stack).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Rust', 'WASM']);
  });

  it('links each project to its folio page', () => {
    render(<FeaturedProjects projects={[project(), project({ slug: 'beta', title: 'Beta' })]} {...props} />);

    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', 'https://folio.example.com/projects/alpha');
    expect(screen.getByRole('link', { name: 'Beta' })).toHaveAttribute('href', 'https://folio.example.com/projects/beta');
  });

  it('links the repo only for public projects', () => {
    render(
      <FeaturedProjects
        projects={[project({ links: { repo: 'https://github.com/x/alpha' } }), project({ slug: 'beta', title: 'Beta', links: {} })]}
        {...props}
      />,
    );

    const links = screen.getAllByRole('link', { name: 'Source code of Alpha' });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://github.com/x/alpha');
  });

  it('links all projects to folio', () => {
    render(<FeaturedProjects projects={[project()]} {...props} />);

    expect(screen.getByRole('link', { name: 'View all projects' })).toHaveAttribute('href', props.allHref);
  });

  it('renders nothing without projects', () => {
    const { container } = render(<FeaturedProjects projects={[]} {...props} />);

    expect(container).toBeEmptyDOMElement();
  });
});
