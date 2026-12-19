// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import { Hero } from './Hero';

const props = {
  name: 'Brian Lusina',
  headline: 'Software engineer',
  intro: 'I build things for the web.',
  workingWith: ['TypeScript', 'Astro'],
  projectsHref: 'https://folio.example.com/',
  blogHref: 'https://blog.example.com/',
};

describe('Hero', () => {
  it('names Brian in the only h1', () => {
    render(<Hero {...props} />);

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Brian Lusina');
    expect(screen.getByText('Software engineer')).toBeInTheDocument();
    expect(screen.getByText('I build things for the web.')).toBeInTheDocument();
  });

  it('links to projects and the blog', () => {
    render(<Hero {...props} />);

    expect(screen.getByRole('link', { name: 'View projects' })).toHaveAttribute('href', props.projectsHref);
    expect(screen.getByRole('link', { name: 'Read the blog' })).toHaveAttribute('href', props.blogHref);
  });

  it('lists the working-with stack', () => {
    render(<Hero {...props} />);

    const list = screen.getByRole('list', { name: 'Working with' });
    expect(within(list).getAllByRole('listitem').map(li => li.textContent)).toEqual(['TypeScript', 'Astro']);
  });

  it('omits the headline and intro when absent', () => {
    render(<Hero {...props} headline={undefined} intro={undefined} workingWith={[]} />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText('Software engineer')).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Working with' })).not.toBeInTheDocument();
  });
});
