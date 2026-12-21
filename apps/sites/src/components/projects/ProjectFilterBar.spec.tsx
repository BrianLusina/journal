// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FilterOptions, ProjectFilters } from '../../projects/filters';
import { ProjectFilterBar } from './ProjectFilterBar';

const event = vi.hoisted(() => vi.fn());
vi.mock('../../analytics', () => ({ siteAnalytics: () => ({ event }) }));

const options: FilterOptions = { kinds: ['oss', 'work'], stacks: ['Go', 'Rust'], statuses: ['wip'] };

const renderBar = (current: ProjectFilters = {}, opts: FilterOptions = options) =>
  render(<ProjectFilterBar options={opts} current={current} isProduction={false} measurementId={undefined} />);

// jsdom cannot navigate; keep link clicks from trying.
const stayPut = (e: Event) => e.preventDefault();
beforeEach(() => {
  event.mockClear();
  document.addEventListener('click', stayPut);
});
afterEach(() => document.removeEventListener('click', stayPut));

describe('ProjectFilterBar', () => {
  it('links each option to its filtered URL', () => {
    renderBar({ kind: 'oss' });

    const link = screen.getByRole('link', { name: 'Go' });
    expect(link).toHaveAttribute('href', '/?kind=oss&stack=Go');
    expect(link).toHaveAttribute('rel', 'nofollow');
    expect(screen.getByRole('link', { name: 'Work' })).toHaveAttribute('href', '/?kind=work');
    expect(screen.getByRole('link', { name: 'In progress' })).toHaveAttribute('href', '/?kind=oss&status=wip');
  });

  it('groups the links under a visible label, with an All link that clears the group', () => {
    renderBar({ kind: 'oss', stack: 'Go' });

    const nav = screen.getByRole('navigation', { name: 'Filter projects' });
    const stack = within(nav).getByRole('group', { name: 'Stack' });
    expect(within(stack).getByRole('link', { name: 'All' })).toHaveAttribute('href', '/?kind=oss');
  });

  it('marks the current value', () => {
    renderBar({ kind: 'oss' });

    expect(screen.getByRole('link', { name: 'Open source' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('link', { name: 'Work' })).not.toHaveAttribute('aria-current');
    const kind = screen.getByRole('group', { name: 'Kind' });
    expect(within(kind).getByRole('link', { name: 'All' })).not.toHaveAttribute('aria-current');
    const stack = screen.getByRole('group', { name: 'Stack' });
    expect(within(stack).getByRole('link', { name: 'All' })).toHaveAttribute('aria-current', 'true');
  });

  it('leaves out a dimension with no options', () => {
    renderBar({}, { kinds: [], stacks: ['Go'], statuses: [] });

    expect(screen.queryByRole('group', { name: 'Kind' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Stack' })).toBeInTheDocument();
  });

  it('sends project_filter when a value is chosen', async () => {
    renderBar();

    await userEvent.click(screen.getByRole('link', { name: 'Go' }));

    expect(event).toHaveBeenCalledWith({ name: 'project_filter', filter: 'stack', value: 'Go' });
  });

  it('sends the raw value, not its label', async () => {
    renderBar();

    await userEvent.click(screen.getByRole('link', { name: 'In progress' }));

    expect(event).toHaveBeenCalledWith({ name: 'project_filter', filter: 'status', value: 'wip' });
  });

  it('sends nothing when a filter is cleared', async () => {
    renderBar({ stack: 'Go' });

    await userEvent.click(within(screen.getByRole('group', { name: 'Stack' })).getByRole('link', { name: 'All' }));

    expect(event).not.toHaveBeenCalled();
  });
});
