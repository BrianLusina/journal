import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { Tag, Tags } from './Tag';

describe('Tags', () => {
  it('links each tag to the href the app builds for its name', () => {
    render(<Tags tags={['Data Structures', 'C#']} hrefFor={name => `/tag/${encodeURIComponent(name)}`} />);

    expect(screen.getByText('#Data Structures')).toHaveAttribute('href', '/tag/Data%20Structures');
    expect(screen.getByText('#C#')).toHaveAttribute('href', '/tag/C%23');
  });

  it('renders repeated tags without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<Tags tags={['Go', 'Go']} hrefFor={name => `/tag/${name}`} />);

      expect(screen.getAllByRole('link', { name: '#Go' })).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});

describe('Tag', () => {
  it('links to the given href', () => {
    render(<Tag name="React" href="https://blog.brianlusina.com/article/tag/React" />);

    expect(screen.getByText('#React')).toHaveAttribute('href', 'https://blog.brianlusina.com/article/tag/React');
  });
});
