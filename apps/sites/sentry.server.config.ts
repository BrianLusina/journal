// Loaded by @sentry/astro before the server takes its first request. src/middleware.ts tags each
// request with its site and environment; the environment is set here too, for errors outside one.
import * as Sentry from '@sentry/astro';
import { sentryOptions, sentryTags } from './src/monitoring';

const options = sentryOptions(import.meta.env.PUBLIC_SENTRY_DSN);
if (options) Sentry.init({ ...options, environment: sentryTags(undefined, process.env.VERCEL_ENV).environment });
