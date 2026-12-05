import { eventParams, type SiteEvent } from './events';

type Gtag = (...args: unknown[]) => void;
type GtagWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag };

export type SiteAnalytics = {
  /** The reader accepted analytics cookies: load gtag.js and start sending. */
  grant(): void;
  /** The reader withdrew consent: deny analytics storage, stop sending, and expire GA's cookies. */
  revoke(): void;
  pageview(path: string): void;
  event(event: SiteEvent): void;
};

/**
 * GA4 for one site, over gtag.js with no SDK. Nothing is sent outside production, or without a
 * measurement ID, or before `grant()`: gtag.js isn't even loaded until then ("basic" Consent Mode),
 * so a reader who declines makes no request to Google. Calls before `grant()` are dropped.
 * Vercel Web Analytics, which is cookieless, counts page views separately.
 */
export function createAnalytics(options: {
  site: 'home' | 'folio';
  isProduction: boolean;
  measurementId: string | undefined;
  window?: Window;
}): SiteAnalytics {
  const { site, isProduction, measurementId } = options;
  const enabled = isProduction && Boolean(measurementId);
  let gtag: Gtag | undefined;
  const currentWindow = () => (options.window ?? window) as GtagWindow;

  return {
    grant() {
      if (!enabled || gtag) return;
      // Read here, not when created: the server renders an island before it hydrates, and has no window.
      const win = currentWindow();
      win.dataLayer = win.dataLayer ?? [];
      // gtag.js reads the queued `arguments` objects, exactly as Google's snippet pushes them.
      gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        win.dataLayer!.push(arguments);
      };
      win.gtag = gtag;
      gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      gtag('js', new Date());
      gtag('consent', 'update', { analytics_storage: 'granted' });
      gtag('config', measurementId, { send_page_view: false, cookie_domain: 'auto' });
      const script = win.document.createElement('script');
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId!)}`;
      win.document.head.appendChild(script);
    },
    revoke() {
      gtag?.('consent', 'update', { analytics_storage: 'denied' });
      gtag = undefined;
      expireGaCookies(currentWindow());
    },
    pageview(path) {
      gtag?.('event', 'page_view', { page_path: path, site });
    },
    event(event) {
      gtag?.('event', event.name, { ...eventParams(event), site });
    },
  };
}

/**
 * GA sets `_ga` and `_ga_<id>` with `cookie_domain: 'auto'`: on the highest domain it can, so the
 * host's own domain or a parent of it. Expire each on the host and every parent of two labels or more.
 */
function expireGaCookies(win: Window): void {
  const names = win.document.cookie
    .split(';')
    .map(part => part.trim().split('=')[0])
    .filter(name => /^_ga(_|$)/.test(name));
  const labels = win.location.hostname.split('.');
  const domains = labels.slice(0, -1).map((_, index) => `.${labels.slice(index).join('.')}`);
  for (const name of names) {
    win.document.cookie = `${name}=; Max-Age=0; Path=/`;
    for (const domain of domains) win.document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${domain}`;
  }
}
