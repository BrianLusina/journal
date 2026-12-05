import type { Mock } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ContactForm, type ContactFields } from './ContactForm';

let turnstileFails = false;
let turnstileRecovers = false;
let tokens = 0;
vi.mock('./Turnstile', async () => {
  const { useEffect } = await import('react');
  return {
    // Gives a new token each time it mounts, like a widget that passes the reader without a challenge,
    // or reports an error, like a script a blocker stopped, and may then pass on Turnstile's own retry.
    Turnstile: ({ onToken, onError }: { onToken: (token: string | undefined) => void; onError?: () => void }) => {
      useEffect(() => {
        queueMicrotask(() => {
          if (!turnstileFails) return onToken(`token-${++tokens}`);
          onError?.();
          if (turnstileRecovers) queueMicrotask(() => onToken(`token-${++tokens}`));
        });
      }, []);
      return <div data-testid="turnstile" />;
    },
  };
});

const answer = (status: number, body: object = {}) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

const fill = async (values: Partial<ContactFields> = {}) => {
  const user = userEvent.setup();
  const { name = 'Ada', email = 'ada@example.com', subject = '', message = 'Hello there.' } = values;
  if (name) await user.type(screen.getByLabelText('Name'), name);
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (subject) await user.type(screen.getByLabelText('Subject (optional)'), subject);
  if (message) await user.type(screen.getByLabelText('Message'), message);
  return user;
};

const submit = () => screen.getByRole('button', { name: 'Send message' });

beforeEach(() => {
  turnstileFails = false;
  turnstileRecovers = false;
  tokens = 0;
  global.fetch = vi.fn(() => answer(200, { ok: true })) as unknown as typeof fetch;
});

describe('ContactForm', () => {
  it('labels every field and marks the required ones', () => {
    const { container } = render(<ContactForm action="/api/contact" />);

    const fields = {
      Name: { required: true, maxLength: 100 },
      Email: { required: true, maxLength: 254 },
      'Subject (optional)': { required: false, maxLength: 150 },
      Message: { required: true, maxLength: 5000 },
    };
    Object.entries(fields).forEach(([label, { required, maxLength }]) => {
      const field = screen.getByLabelText(label) as HTMLInputElement;
      expect(field.required).toBe(required);
      expect(field.maxLength).toBe(maxLength);
    });
    const honeypot = container.querySelector('input[name="website"]') as HTMLInputElement;
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("shows validate's errors inline and does not post", async () => {
    const validate = vi.fn(() => ({ email: 'Please enter a valid email address.' }));
    render(<ContactForm action="/api/contact" validate={validate} />);
    const user = await fill();

    await user.click(submit());

    const email = screen.getByLabelText('Email');
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email).toHaveAccessibleDescription('Please enter a valid email address.');
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-invalid', 'false');
    expect(validate).toHaveBeenCalledWith({ name: 'Ada', email: 'ada@example.com', subject: '', message: 'Hello there.' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('posts the fields, the honeypot and the Turnstile token as JSON to action', async () => {
    render(<ContactForm action="/api/contact" turnstileSiteKey="site-key" />);
    const user = await fill({ subject: 'Hi' });
    await waitFor(() => expect(submit()).toBeEnabled());

    await user.click(submit());

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
    const [url, init] = (global.fetch as Mock).mock.calls[0];
    expect(url).toBe('/api/contact');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(JSON.parse(init.body)).toEqual({
      name: 'Ada',
      email: 'ada@example.com',
      subject: 'Hi',
      message: 'Hello there.',
      website: '',
      turnstileToken: 'token-1',
    });
  });

  it("shows the server's field errors from a 400", async () => {
    global.fetch = vi.fn(() =>
      answer(400, { error: 'Invalid request', fieldErrors: { email: ['Please enter a valid email address.', 'More'] } }),
    ) as unknown as typeof fetch;
    const onResult = vi.fn();
    render(<ContactForm action="/api/contact" onResult={onResult} />);
    const user = await fill();

    await user.click(submit());

    await waitFor(() =>
      expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Please enter a valid email address.'),
    );
    expect(onResult).toHaveBeenCalledWith('failure');
  });

  it('shows success, clears the form and reports success on 200', async () => {
    const onResult = vi.fn();
    render(<ContactForm action="/api/contact" onResult={onResult} />);
    const user = await fill();

    await user.click(submit());

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Thanks, your message is on its way.'));
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Message')).toHaveValue('');
    expect(onResult).toHaveBeenCalledWith('success');
  });

  it.each([
    ['429', () => answer(429), 'Too many messages. Please try again in a few minutes.'],
    ['502', () => answer(502), 'Your message could not be sent. Please try again later.'],
    ['503', () => answer(503), 'Your message could not be sent. Please try again later.'],
    ['a 400 without field errors', () => answer(400, { error: 'The captcha check failed.' }), 'Your message could not be sent. Please try again later.'],
    ['a network error', () => Promise.reject(new TypeError('fetch failed')), 'Your message could not be sent. Please try again later.'],
  ])('shows a retry message and reports failure on %s', async (_, reply, text) => {
    global.fetch = vi.fn(reply) as unknown as typeof fetch;
    const onResult = vi.fn();
    render(<ContactForm action="/api/contact" onResult={onResult} />);
    const user = await fill();

    await user.click(submit());

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(text));
    expect(onResult).toHaveBeenCalledWith('failure');
    // The reader's message is kept, so they can try again.
    expect(screen.getByLabelText('Message')).toHaveValue('Hello there.');
  });

  it('disables submit while sending', async () => {
    let finish: (response: Response) => void = () => undefined;
    global.fetch = vi.fn(() => new Promise<Response>(resolve => (finish = resolve))) as unknown as typeof fetch;
    render(<ContactForm action="/api/contact" />);
    const user = await fill();

    await user.click(submit());

    expect(screen.getByRole('button', { name: 'Sending…' })).toBeDisabled();
    await act(async () => finish(new Response('{}', { status: 200 })));
    expect(submit()).toBeEnabled();
  });

  it('disables submit until Turnstile gives a token when a site key is set', async () => {
    render(<ContactForm action="/api/contact" turnstileSiteKey="site-key" />);
    expect(submit()).toBeDisabled();
    await waitFor(() => expect(submit()).toBeEnabled());
  });

  it('sends a new Turnstile token with each attempt, since a token works once', async () => {
    global.fetch = vi.fn(() => answer(502)) as unknown as typeof fetch;
    render(<ContactForm action="/api/contact" turnstileSiteKey="site-key" />);
    const user = await fill();
    await waitFor(() => expect(submit()).toBeEnabled());

    await user.click(submit());
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    await waitFor(() => expect(submit()).toBeEnabled());
    await user.click(submit());

    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(2));
    const sent = (global.fetch as unknown as Mock).mock.calls.map(([, init]) => JSON.parse(init.body).turnstileToken);
    expect(sent).toEqual(['token-1', 'token-2']);
  });

  it('keeps the fields as sent while sending, so a reply cannot wipe later edits', async () => {
    let finish: (response: Response) => void = () => undefined;
    global.fetch = vi.fn(() => new Promise<Response>(resolve => (finish = resolve))) as unknown as typeof fetch;
    render(<ContactForm action="/api/contact" />);
    const user = await fill();

    await user.click(submit());
    await user.type(screen.getByLabelText('Message'), ' And more.');

    expect(screen.getByLabelText('Message')).toHaveValue('Hello there.');
    await act(async () => finish(new Response('{}', { status: 200 })));
    expect(screen.getByLabelText('Message')).toHaveValue('');
  });

  it('submits on Enter like any form', async () => {
    render(<ContactForm action="/api/contact" />);
    const user = await fill();
    await user.type(screen.getByLabelText('Name'), '{Enter}');
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));
  });

  it('clears the spam-check failure when Turnstile passes on its own retry', async () => {
    turnstileFails = true;
    turnstileRecovers = true;
    render(<ContactForm action="/api/contact" turnstileSiteKey="site-key" />);

    await waitFor(() => expect(submit()).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says so when the Turnstile check cannot load, and lets the reader try it again', async () => {
    turnstileFails = true;
    render(<ContactForm action="/api/contact" turnstileSiteKey="site-key" />);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The spam check could not load. Please allow challenges.cloudflare.com, or try again later.',
      ),
    );
    expect(submit()).toBeDisabled();
    const widget = screen.getByTestId('turnstile');

    turnstileFails = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try the spam check again' }));

    await waitFor(() => expect(submit()).toBeEnabled());
    expect(screen.getByTestId('turnstile')).not.toBe(widget);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it("moves focus to the first field validate rejects", async () => {
    const validate = vi.fn(() => ({ message: 'Please enter a message.', email: 'Please enter a valid email address.' }));
    render(<ContactForm action="/api/contact" validate={validate} />);
    const user = await fill();

    await user.click(submit());

    expect(screen.getByLabelText('Email')).toHaveFocus();
  });

  it("moves focus to the first field the server rejects", async () => {
    global.fetch = vi.fn(() =>
      answer(400, { error: 'Invalid request', fieldErrors: { message: ['Too long.'], name: ['Please enter your name.'] } }),
    ) as unknown as typeof fetch;
    render(<ContactForm action="/api/contact" />);
    const user = await fill();

    await user.click(submit());

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus());
  });
});
