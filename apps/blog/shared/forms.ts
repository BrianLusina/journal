/*
 * The contact and newsletter forms validate with these schemas in the browser (src/) and again in
 * the functions (api/). They live in shared/, not api/, so Vite never serves a source module from
 * the /api path that the dev server proxies to `vercel dev`. The schemas themselves live in
 * @brianlusina/server/schemas, which is free of Node APIs: the browser bundle imports it.
 */
export {
  contactSchema,
  subscribeSchema,
  type ContactValues,
  type SubscribeValues,
} from '@brianlusina/server/schemas';
