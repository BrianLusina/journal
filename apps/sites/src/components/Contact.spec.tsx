// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { siteAnalytics } from '../analytics';
import { Contact } from './Contact';

const analytics = { grant: vi.fn(), pageview: vi.fn(), event: vi.fn(), revoke: vi.fn() };
vi.mock('../analytics', () => ({ siteAnalytics: vi.fn(() => analytics) }));

const props = { site: 'home' as const, isProduction: true, measurementId: 'G-TEST', turnstileSiteKey: undefined };

beforeEach(() => {
  analytics.event.mockClear();
  global.fetch = vi.fn(() => Promise.resolve(new Response('{"ok":true}', { status: 200 }))) as unknown as typeof fetch;
});

describe('Contact', () => {
  it('validates with the shared schema', async () => {
    render(<Contact {...props} />);

    await userEvent.click(screen.getByRole('button', { name: 'Send message' }));

    expect(screen.getByText('Please enter your name.')).toBeInTheDocument();
    expect(screen.getByText('Please enter your email address.')).toBeInTheDocument();
    expect(screen.getByText('Please enter a message.')).toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('reports the outcome to analytics', async () => {
    const user = userEvent.setup();
    render(<Contact {...props} />);
    await user.type(screen.getByLabelText('Name'), 'Ada');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Message'), 'Hello.');

    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => expect(analytics.event).toHaveBeenCalledWith({ name: 'contact_submit', outcome: 'success' }));
    expect(siteAnalytics).toHaveBeenCalledWith({ site: 'home', isProduction: true, measurementId: 'G-TEST' });
    expect(global.fetch).toHaveBeenCalledWith('/api/contact', expect.objectContaining({ method: 'POST' }));
  });
});
