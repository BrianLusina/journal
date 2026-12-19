import type { FormRequest, FormResponse } from '../forms/handler';

/**
 * Mounts a form handler on a Fetch API request, as in an Astro API route. A body that isn't JSON
 * reaches the handler as undefined, which it answers with 400.
 */
export function toFetchHandler(handler: (request: FormRequest) => Promise<FormResponse>) {
  return async (request: Request, ip: string): Promise<Response> => {
    const body: unknown = await request.json().catch(() => undefined);
    const authorization = request.headers.get('authorization');
    const { status, body: answer, headers = {} } = await handler({
      method: request.method,
      body,
      ip,
      ...(authorization ? { authorization } : {}),
    });
    return new Response(JSON.stringify(answer), {
      status,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  };
}
