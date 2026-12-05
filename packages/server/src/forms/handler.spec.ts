import type { Mock } from 'vitest';
import { z } from 'zod';
import { createFormHandler, type FormRequest } from './handler';

const schema = z.object({ email: z.string().email(), website: z.string().optional() });
const env = { RESEND_API_KEY: 're_test', TURNSTILE_SECRET_KEY: 'ts_secret' };
const valid = { email: 'ada@example.com', website: '' };

const ok = () => Promise.resolve(new Response('{}', { status: 200 }));
const request = (body: unknown, overrides: Partial<FormRequest> = {}): FormRequest => ({
  method: 'POST',
  body,
  ip: '203.0.113.9',
  ...overrides,
});

const setup = (options: { turnstile?: boolean; limited?: boolean; processEnv?: Record<string, string | undefined> } = {}) => {
  const deliver = vi.fn(ok);
  const rateLimiter = vi.fn(() => Promise.resolve(options.limited ?? false));
  const handler = createFormHandler({
    form: 'contact',
    schema,
    env: options.turnstile ? ['RESEND_API_KEY', 'TURNSTILE_SECRET_KEY'] : ['RESEND_API_KEY'],
    turnstile: options.turnstile,
    deliver,
    rateLimiter,
    processEnv: options.processEnv ?? env,
  });
  return { handler, deliver, rateLimiter };
};

/** What siteverify answers, stubbed on global fetch. */
const siteverify = (answer: () => Promise<Response>) => {
  global.fetch = vi.fn(answer) as unknown as typeof fetch;
  return global.fetch as unknown as Mock;
};

describe('createFormHandler', () => {
  it('answers 405 with Allow: POST to anything but POST', async () => {
    const { handler, deliver } = setup();
    expect(await handler(request(undefined, { method: 'GET' }))).toEqual({
      status: 405,
      body: { error: 'Method not allowed' },
      headers: { Allow: 'POST' },
    });
    expect(deliver).not.toHaveBeenCalled();
  });

  it('answers 503 and logs the name while an env variable is missing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { handler, deliver } = setup({ processEnv: {} });
    expect(await handler(request(valid))).toEqual({ status: 503, body: { error: 'This form is not configured' } });
    expect(error).toHaveBeenCalledWith('Form not configured, missing: RESEND_API_KEY');
    expect(deliver).not.toHaveBeenCalled();
  });

  it('answers 429 when limited', async () => {
    const { handler, deliver } = setup({ limited: true });
    expect(await handler(request(valid))).toEqual({
      status: 429,
      body: { error: 'Too many requests, please try again later' },
    });
    expect(deliver).not.toHaveBeenCalled();
  });

  it('names the form and the IP in the rate-limit key', async () => {
    const { handler, rateLimiter } = setup();
    await handler(request(valid));
    expect(rateLimiter).toHaveBeenCalledWith('rl:contact:203.0.113.9');
  });

  it('answers 200 to a filled honeypot and delivers nothing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { handler, deliver } = setup();
    expect(await handler(request({ ...valid, website: 'https://spam.example' }))).toEqual({
      status: 200,
      body: { ok: true },
    });
    expect(deliver).not.toHaveBeenCalled();
  });

  it('answers 400 with the field errors', async () => {
    const { handler, deliver } = setup();
    const answer = await handler(request({ email: 'nope' }));
    expect(answer.status).toBe(400);
    expect(answer.body.error).toBe('Invalid request');
    expect(Object.keys(answer.body.fieldErrors as object)).toEqual(['email']);
    expect(deliver).not.toHaveBeenCalled();
  });

  it.each([undefined, 'email=ada@example.com', null, 42])('answers 400 to the body %s', async body => {
    const { handler, deliver } = setup();
    expect((await handler(request(body))).status).toBe(400);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('delivers the parsed values with the env and answers 200', async () => {
    const { handler, deliver } = setup();
    expect(await handler(request(valid))).toEqual({ status: 200, body: { ok: true } });
    expect(deliver).toHaveBeenCalledWith(valid, { RESEND_API_KEY: 're_test' });
  });

  it('answers 200 when an error answer still means delivered', async () => {
    const handler = createFormHandler({
      form: 'subscribe',
      schema,
      env: [],
      deliver: () => Promise.resolve(new Response('Contact already exists', { status: 409 })),
      isAlsoDelivered: status => status === 409,
      rateLimiter: () => Promise.resolve(false),
      processEnv: {},
    });
    expect(await handler(request(valid))).toEqual({ status: 200, body: { ok: true } });
  });

  it.each([
    ['answers with an error', () => Promise.resolve(new Response('{"message":"bad from"}', { status: 422 }))],
    ['rejects', () => Promise.reject(new Error('network down'))],
  ])('answers 502 and logs it when Resend %s', async (_, answer) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const handler = createFormHandler({
      form: 'contact',
      schema,
      env: [],
      deliver: answer,
      rateLimiter: () => Promise.resolve(false),
      processEnv: {},
    });
    expect(await handler(request(valid))).toEqual({ status: 502, body: { error: 'Unable to send the form' } });
    expect(error).toHaveBeenCalled();
  });

  it('reads the env at request time when none is injected', async () => {
    const original = process.env;
    process.env = { ...original, RESEND_API_KEY: 'from_process' };
    try {
      const deliver = vi.fn(ok);
      const handler = createFormHandler({
        form: 'contact',
        schema,
        env: ['RESEND_API_KEY'],
        deliver,
        rateLimiter: () => Promise.resolve(false),
      });
      await handler(request(valid));
      expect(deliver).toHaveBeenCalledWith(valid, { RESEND_API_KEY: 'from_process' });
    } finally {
      process.env = original;
    }
  });

  describe('with turnstile: true', () => {
    it('requires TURNSTILE_SECRET_KEY like any other env name', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const { handler } = setup({ turnstile: true, processEnv: { RESEND_API_KEY: 're_test' } });
      expect((await handler(request(valid))).status).toBe(503);
    });

    it.each([
      ['a missing token', undefined, () => ok()],
      ['a failed token', 'bad', () => Promise.resolve(new Response('{"success":false}', { status: 200 }))],
    ])('answers 400 to %s and delivers nothing', async (_, token, answer) => {
      siteverify(answer);
      const { handler, deliver } = setup({ turnstile: true });
      expect(await handler(request({ ...valid, turnstileToken: token }))).toEqual({
        status: 400,
        body: { error: 'The captcha check failed. Please try again.' },
      });
      expect(deliver).not.toHaveBeenCalled();
    });

    it('answers 502 and delivers nothing when siteverify is unavailable', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      siteverify(() => Promise.reject(new Error('down')));
      const { handler, deliver } = setup({ turnstile: true });
      expect(await handler(request({ ...valid, turnstileToken: 'tok' }))).toEqual({
        status: 502,
        body: { error: 'The captcha check is unavailable. Please try again later.' },
      });
      expect(deliver).not.toHaveBeenCalled();
    });

    it('reads the token from body.turnstileToken, verifies it with the secret and IP, and does not deliver it', async () => {
      const fetch = siteverify(() => Promise.resolve(new Response('{"success":true}', { status: 200 })));
      const { handler, deliver } = setup({ turnstile: true });
      expect(await handler(request({ ...valid, turnstileToken: 'tok' }))).toEqual({ status: 200, body: { ok: true } });
      expect(String(fetch.mock.calls[0][1].body)).toBe('secret=ts_secret&response=tok&remoteip=203.0.113.9');
      expect(deliver).toHaveBeenCalledWith(valid, env);
    });
  });
});
