const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** How long a form waits on Cloudflare before it answers that the check is unavailable. */
export const TURNSTILE_TIMEOUT_MS = 5_000;

/**
 * Checks a Turnstile token with Cloudflare. 'failed' means the token is missing or Cloudflare
 * rejected it; 'unavailable' means Cloudflare couldn't be asked, so the reader can try again.
 */
export async function verifyTurnstile(
  token: string | undefined,
  { secret, ip, fetch = globalThis.fetch }: { secret: string; ip: string; fetch?: typeof globalThis.fetch },
): Promise<'passed' | 'failed' | 'unavailable'> {
  if (!token) return 'failed';
  try {
    const answer = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString(),
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
    });
    if (!answer.ok) {
      console.error(`Turnstile answered ${answer.status}`);
      return 'unavailable';
    }
    const { success } = (await answer.json()) as { success?: unknown };
    return success === true ? 'passed' : 'failed';
  } catch (error) {
    console.error('Turnstile request failed', error);
    return 'unavailable';
  }
}
