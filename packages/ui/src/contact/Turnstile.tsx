import { useEffect, useRef, type FC } from 'react';

export const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string | undefined;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<void> | undefined;

/** Loads Cloudflare's script once per page, however many widgets ask for it. */
function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    const failed = () => {
      loading = undefined;
      script.remove();
      reject(new Error('Turnstile failed to load'));
    };
    // Forgotten once loaded: window.turnstile answers from then on.
    script.onload = () => {
      if (!window.turnstile) return failed();
      loading = undefined;
      resolve();
    };
    script.onerror = failed;
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Cloudflare Turnstile, rendered explicitly. `onToken` gets each new token, and undefined when the
 * token expires or the check fails, so the form can't be sent with a token the server will refuse.
 * `onError` is called when the script can't load (a blocker, an outage) or the widget fails, so the
 * form can say why it can't be sent.
 */
export const Turnstile: FC<{
  siteKey: string;
  onToken: (token: string | undefined) => void;
  onError?: () => void;
}> = ({ siteKey, onToken, onError }) => {
  const container = useRef<HTMLDivElement>(null);
  // The latest callback, so a parent re-rendering with a new function doesn't re-render the widget.
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const fail = () => {
    onTokenRef.current(undefined);
    onErrorRef.current?.();
  };

  useEffect(() => {
    let cancelled = false;
    let widgetId: string | undefined;
    loadTurnstile()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId = window.turnstile.render(container.current, {
          sitekey: siteKey,
          callback: token => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(undefined),
          'error-callback': fail,
        });
      })
      .catch(() => {
        if (!cancelled) fail();
      });
    return () => {
      cancelled = true;
      if (widgetId !== undefined) window.turnstile?.remove(widgetId);
    };
  }, [siteKey]);

  return <div ref={container} />;
};
