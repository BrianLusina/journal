import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { ChipList } from './ChipList';

describe('ChipList', () => {
  it('lists each item under its label', () => {
    render(<ChipList label="Stack" items={['TypeScript', 'Go']} />);

    const list = screen.getByRole('list', { name: 'Stack' });
    expect(Array.from(list.querySelectorAll('li'), li => li.textContent)).toEqual(['TypeScript', 'Go']);
  });

  it('renders nothing without items', () => {
    const { container } = render(<ChipList label="Stack" items={[]} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('uses small text unless asked for larger', () => {
    render(
      <>
        <ChipList label="Small" items={['a']} />
        <ChipList label="Larger" items={['b']} size="sm" />
      </>,
    );

    expect(screen.getByText('a')).toHaveClass('text-xs');
    expect(screen.getByText('b')).toHaveClass('text-sm');
  });

  it('adds a class to the list', () => {
    render(<ChipList label="Stack" items={['a']} className="mt-4" />);

    expect(screen.getByRole('list', { name: 'Stack' })).toHaveClass('mt-4', 'flex');
  });

  it('renders repeated items without a duplicate key warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(<ChipList label="Stack" items={['Go', 'Go']} />);

      expect(screen.getAllByText('Go')).toHaveLength(2);

      expect(error.mock.calls.map(args => args.join(' ')).filter(message => message.includes('same key'))).toEqual([]);
    } finally {
      error.mockRestore();
    }
  });
});
