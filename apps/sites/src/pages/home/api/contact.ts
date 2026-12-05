import type { APIRoute } from 'astro';
import { createContactHandler, toFetchHandler } from '@brianlusina/server';

// The shared contact handler, mounted on home only: folio links here. Messages say they came from
// home, whatever the body claims, and need a Turnstile token.
const handle = toFetchHandler(createContactHandler({ site: 'home', turnstile: true }));

export const POST: APIRoute = ({ request, clientAddress }) => handle(request, clientAddress);
