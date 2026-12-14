import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { FormRequest, FormResponse } from '../forms/handler';

/**
 * The client's address. Vercel sets x-forwarded-for itself; on another host, the proxy in front
 * must overwrite it too, or a client can send a new value with each request.
 */
function clientAddress(request: VercelRequest): string {
  const forwarded = request.headers['x-forwarded-for'];
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0].trim();
  return first || request.socket?.remoteAddress || 'unknown';
}

/** Mounts a form handler as a Vercel Node function. Vercel has already parsed a JSON body. */
export function toVercelHandler(handler: (request: FormRequest) => Promise<FormResponse>) {
  return async (request: VercelRequest, response: VercelResponse): Promise<VercelResponse> => {
    const { authorization } = request.headers;
    const { status, body, headers = {} } = await handler({
      method: request.method ?? '',
      body: request.body,
      ip: clientAddress(request),
      ...(authorization ? { authorization } : {}),
    });
    Object.entries(headers).forEach(([name, value]) => response.setHeader(name, value));
    return response.status(status).json(body);
  };
}
