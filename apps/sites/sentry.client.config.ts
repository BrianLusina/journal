// Loaded on every page by @sentry/astro. Base.astro renders the tags onto <html>.
import * as Sentry from '@sentry/astro';
import { sentryOptions, sentryTags } from './src/monitoring';

const options = sentryOptions(import.meta.env.PUBLIC_SENTRY_DSN);
if (options) {
  const { site, environment } = document.documentElement.dataset;
  const tags = sentryTags(site, environment);
  Sentry.init({
    ...options,
    environment: tags.environment,
    initialScope: { tags },
    // Traces page loads, with their Web Vitals. No session replay.
    integrations: [Sentry.browserTracingIntegration()],
  });
}
