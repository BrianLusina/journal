import type { Mock } from 'vitest';
import { createContactHandler } from './contact';
import type { FormRequest } from '../forms/handler';

const env = {
  RESEND_API_KEY: 're_test',
  CONTACT_TO_EMAIL: 'owner@example.com',
  CONTACT_FROM_EMAIL: 'Site <forms@example.com>',
};
const message = { name: 'Ada', email: 'ada@example.com', subject: 'Hello', message: 'Lovely site.', website: '' };

let lastAddress = 0;
const request = (body: unknown): FormRequest => ({ method: 'POST', body, ip: `198.51.100.${++lastAddress}` });
const fetchMock = () => global.fetch as unknown as Mock;
/** The JSON body of the email sent to Resend. */
const email = () => {
  const call = fetchMock().mock.calls.find(([url]) => url === 'https://api.resend.com/emails');
  return JSON.parse(call?.[1].body);
};

const originalEnv = process.env;

beforeEach(() => {
  process.env = { ...originalEnv, ...env };
  // Set only where a test asks for it, so a key in the shell can't change the answer.
  delete process.env.TURNSTILE_SECRET_KEY;
  global.fetch = vi.fn(() => Promise.resolve(new Response('{"success":true}', { status: 200 }))) as unknown as typeof fetch;
});

afterAll(() => {
  process.env = originalEnv;
});

describe('createContactHandler', () => {
  it('emails the owner with the site named, and replies going to the reader', async () => {
    const handle = createContactHandler({ site: 'home', turnstile: false });

    expect(await handle(request(message))).toEqual({ status: 200, body: { ok: true } });
    expect(email()).toEqual({
      from: 'Site <forms@example.com>',
      to: 'owner@example.com',
      reply_to: 'ada@example.com',
      subject: 'Contact form: Hello',
      text: 'From: Ada <ada@example.com>\nSite: home\n\nLovely site.',
    });
  });

  it('records the mounted site even when the body names another', async () => {
    await createContactHandler({ site: 'home', turnstile: false })(request({ ...message, site: 'blog' }));
    expect(email().text).toContain('\nSite: home\n');
  });

  it('collapses line breaks in the subject', async () => {
    const handle = createContactHandler({ site: 'folio', turnstile: false });

    await handle(request({ ...message, subject: 'Hi\r\nBcc: x@y.z' }));
    expect(email().subject).toBe('Contact form: Hi Bcc: x@y.z');

    fetchMock().mockClear();
    await handle(request({ ...message, subject: '', name: 'Ada\nEve' }));
    expect(email().subject).toBe('Contact form: message from Ada Eve');
  });

  it('requires TURNSTILE_SECRET_KEY only when turnstile is on', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect((await createContactHandler({ site: 'blog', turnstile: false })(request(message))).status).toBe(200);
    expect((await createContactHandler({ site: 'home', turnstile: true })(request(message))).status).toBe(503);

    process.env.TURNSTILE_SECRET_KEY = 'ts';
    const answer = await createContactHandler({ site: 'home', turnstile: true })(request({ ...message, turnstileToken: 't' }));
    expect(answer.status).toBe(200);
  });
});
