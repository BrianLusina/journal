import type { z } from 'zod';
import { createRateLimiter, rateLimitStoreFromEnv } from './rateLimit';
import { verifyTurnstile } from './turnstile';

// Resend answers in well under a second; past this, the reader gets an error instead of waiting
// for the platform to end the function.
export const RESEND_TIMEOUT_MS = 10 * 1000;

/** A form request, whatever the platform: adapters build it from a Vercel or Fetch request. */
export type FormRequest = { method: string; body: unknown; ip: string; authorization?: string };
/** The answer, sent as JSON with `status` and `headers`. */
export type FormResponse = { status: number; body: Record<string, unknown>; headers?: Record<string, string> };

/** POSTs `body` as JSON to Resend's REST API. */
export function resend(path: string, apiKey: string, body: object) {
  return fetch(`https://api.resend.com${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
  });
}

type FormHandlerOptions<Schema extends z.ZodTypeAny, Env extends string> = {
  /** Names the form in the rate-limit key, so each form has its own limit. */
  form: string;
  schema: Schema;
  /** The environment variables the form needs. The form answers 503 while any is missing. */
  env: readonly Env[];
  /** Requires a passing Turnstile token in `body.turnstileToken`, checked with `TURNSTILE_SECRET_KEY`. */
  turnstile?: boolean;
  /** Sends the form to Resend. */
  deliver: (values: z.infer<Schema>, env: Record<Env, string>) => Promise<Response>;
  /** Whether an error answer from Resend still means the form went through. */
  isAlsoDelivered?: (status: number, body: string) => boolean;
  /** Resolves to true when the key is over its limit. Defaults to Upstash when configured, else memory. */
  rateLimiter?: (key: string) => Promise<boolean>;
  /** Where the env is read from, at each request. Defaults to `process.env`. */
  processEnv?: Record<string, string | undefined>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A function that takes a form POSTed as JSON, checks it against `schema` (the one the browser
 * validates with) and hands it to `deliver`. It checks, in order: the method, the env, the rate
 * limit, the honeypot, Turnstile, then the schema.
 */
export function createFormHandler<Schema extends z.ZodTypeAny, Env extends string>({
  form,
  schema,
  env,
  turnstile = false,
  deliver,
  isAlsoDelivered = () => false,
  rateLimiter,
  processEnv,
}: FormHandlerOptions<Schema, Env>) {
  const isRateLimited =
    rateLimiter ?? createRateLimiter({ store: rateLimitStoreFromEnv(processEnv ?? process.env) });
  const required: readonly string[] = turnstile ? [...env, 'TURNSTILE_SECRET_KEY'] : env;

  return async function handler({ method, body, ip }: FormRequest): Promise<FormResponse> {
    if (method !== 'POST') {
      return { status: 405, body: { error: 'Method not allowed' }, headers: { Allow: 'POST' } };
    }

    const source = processEnv ?? process.env;
    const missing = [...new Set(required)].filter(name => !source[name]);
    if (missing.length > 0) {
      console.error(`Form not configured, missing: ${missing.join(', ')}`);
      return { status: 503, body: { error: 'This form is not configured' } };
    }

    if (await isRateLimited(`rl:${form}:${ip}`)) {
      return { status: 429, body: { error: 'Too many requests, please try again later' } };
    }

    // A filled honeypot gets the same answer as a delivered form, so bots learn nothing.
    if (isObject(body) && body.website) {
      // Logged so that readers whose autofill fills the honeypot show up.
      console.warn('Honeypot filled, form dropped');
      return { status: 200, body: { ok: true } };
    }

    if (turnstile) {
      const token = isObject(body) && typeof body.turnstileToken === 'string' ? body.turnstileToken : undefined;
      const check = await verifyTurnstile(token, { secret: source.TURNSTILE_SECRET_KEY as string, ip });
      if (check === 'failed') return { status: 400, body: { error: 'The captcha check failed. Please try again.' } };
      if (check === 'unavailable') {
        return { status: 502, body: { error: 'The captcha check is unavailable. Please try again later.' } };
      }
    }

    const result = schema.safeParse(body);
    if (!result.success) {
      return { status: 400, body: { error: 'Invalid request', fieldErrors: result.error.flatten().fieldErrors } };
    }

    try {
      const values = Object.fromEntries(env.map(name => [name, source[name]])) as Record<Env, string>;
      const answer = await deliver(result.data, values);
      const text = answer.ok ? '' : await answer.text();
      if (answer.ok || isAlsoDelivered(answer.status, text)) {
        return { status: 200, body: { ok: true } };
      }
      // What Resend said stays in the logs: it can name the account's addresses and settings.
      console.error(`Resend answered ${answer.status}: ${text}`);
    } catch (error) {
      console.error('Resend request failed', error);
    }
    return { status: 502, body: { error: 'Unable to send the form' } };
  };
}
