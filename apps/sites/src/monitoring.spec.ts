import { sentryOptions, sentryTags } from './monitoring';

describe('sentryTags', () => {
  it('names the site and the Vercel environment', () => {
    expect(sentryTags('folio', 'preview')).toEqual({ site: 'folio', environment: 'preview' });
  });

  it("falls back to 'none' and 'development' when neither is known", () => {
    expect(sentryTags(undefined, undefined)).toEqual({ site: 'none', environment: 'development' });
  });
});

describe('sentryOptions', () => {
  it('turns Sentry off without a DSN', () => {
    expect(sentryOptions(undefined)).toBeUndefined();
    expect(sentryOptions('')).toBeUndefined();
  });

  it('collects nothing that identifies a reader', () => {
    const options = sentryOptions('https://k@o0.ingest.sentry.io/1');

    expect(options).toMatchObject({ dsn: 'https://k@o0.ingest.sentry.io/1', tracesSampleRate: 0.2 });
    // Sentry 11 replaced sendDefaultPii with dataCollection, which collects all of these by default.
    expect(options?.dataCollection).toEqual({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
  });
});
