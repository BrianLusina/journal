// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import type { ExperienceEntry } from '@brianlusina/cms/site';
import { ExperienceTimeline } from './ExperienceTimeline';

const entry = (over: Partial<ExperienceEntry>): ExperienceEntry => ({
  id: 'x',
  kind: 'role',
  title: 'Engineer',
  organisation: 'Acme',
  start: '2020-01-01',
  highlights: [],
  stack: [],
  ...over,
});

describe('ExperienceTimeline', () => {
  it('lists roles newest first, current role first', () => {
    render(
      <ExperienceTimeline
        entries={[
          entry({ id: 'a', title: 'Older', start: '2018-01-01', end: '2020-01-01' }),
          entry({ id: 'b', title: 'Current', start: '2022-05-01' }),
          entry({ id: 'c', title: 'Middle', start: '2020-02-01', end: '2022-04-01' }),
        ]}
      />,
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Experience' })).toBeInTheDocument();
    const titles = screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);
    expect(titles).toEqual(['Current', 'Middle', 'Older']);
    expect(screen.getByText('May 2022 – Present')).toBeInTheDocument();
    expect(screen.getByText('Feb 2020 – Apr 2022')).toBeInTheDocument();
  });

  it("shows each role's highlights and stack", () => {
    render(
      <ExperienceTimeline
        entries={[entry({ summary: 'Led the team.', highlights: ['Shipped X', 'Cut Y'], stack: ['Go', 'Postgres'], organisation: 'Acme', location: 'Remote' })]}
      />,
    );

    expect(screen.getByText('Acme · Remote')).toBeInTheDocument();
    expect(screen.getByText('Led the team.')).toBeInTheDocument();
    expect(screen.getByText('Shipped X')).toBeInTheDocument();
    expect(screen.getByText('Cut Y')).toBeInTheDocument();
    const stack = screen.getByRole('list', { name: 'Stack' });
    expect(within(stack).getAllByRole('listitem').map(li => li.textContent)).toEqual(['Go', 'Postgres']);
  });

  it('lists education and certifications under their own h3', () => {
    render(
      <ExperienceTimeline
        entries={[
          entry({ id: 'r', title: 'Role' }),
          entry({ id: 'e', kind: 'education', title: 'BSc Computing', organisation: 'Uni' }),
          entry({ id: 'c', kind: 'certification', title: 'Cert One', organisation: 'Body', url: 'https://example.com/cert' }),
        ]}
      />,
    );

    expect(screen.getByRole('heading', { level: 3, name: 'Education' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Certifications' })).toBeInTheDocument();
    expect(screen.getByText('BSc Computing')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cert One' })).toHaveAttribute('href', 'https://example.com/cert');
    expect(screen.queryByRole('heading', { level: 3, name: 'BSc Computing' })).not.toBeInTheDocument();
  });

  it('renders nothing without entries', () => {
    const { container } = render(<ExperienceTimeline entries={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders no empty role list', () => {
    const { container } = render(<ExperienceTimeline entries={[entry({ kind: 'education', title: 'BSc Computing' })]} />);

    expect(container.querySelector('ol')).toBeNull();
    expect(screen.getByRole('heading', { level: 3, name: 'Education' })).toBeInTheDocument();
  });

  it('renders repeated highlights without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<ExperienceTimeline entries={[entry({ highlights: ['Shipped', 'Shipped'] })]} />);

      expect(screen.getAllByText('Shipped')).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});
