import { act, render } from '@testing-library/react';
import { Turnstile, TURNSTILE_SCRIPT_URL } from './Turnstile';

type RenderOptions = {
  sitekey: string;
  callback: (token: string) => void;
  'expired-callback': () => void;
  'error-callback': () => void;
};

const fakeTurnstile = () => ({
  render: vi.fn((_container: HTMLElement, _options: RenderOptions) => 'widget-1'),
  remove: vi.fn(),
});

const scripts = () => document.querySelectorAll(`script[src="${TURNSTILE_SCRIPT_URL}"]`);

/** Finishes loading the injected script, as the browser would, with `turnstile` defined. */
const loadScript = async (turnstile: ReturnType<typeof fakeTurnstile>) => {
  window.turnstile = turnstile;
  await act(async () => {
    scripts()[0].dispatchEvent(new Event('load'));
  });
};

afterEach(() => {
  delete window.turnstile;
  scripts().forEach(script => script.remove());
});

describe('Turnstile', () => {
  it('injects the script once and renders explicitly with the site key', async () => {
    const turnstile = fakeTurnstile();
    render(
      <>
        <Turnstile siteKey="key-1" onToken={() => undefined} />
        <Turnstile siteKey="key-1" onToken={() => undefined} />
      </>,
    );

    expect(scripts()).toHaveLength(1);
    await loadScript(turnstile);

    expect(turnstile.render).toHaveBeenCalledTimes(2);
    expect(turnstile.render.mock.calls[0][0]).toBeInstanceOf(HTMLElement);
    expect(turnstile.render.mock.calls[0][1].sitekey).toBe('key-1');
  });

  it('passes the token, and undefined on expiry or error', async () => {
    const turnstile = fakeTurnstile();
    const onToken = vi.fn();
    render(<Turnstile siteKey="key-1" onToken={onToken} />);
    await loadScript(turnstile);
    const options = turnstile.render.mock.calls[0][1];

    act(() => options.callback('token-1'));
    act(() => options['expired-callback']());
    act(() => options['error-callback']());

    expect(onToken.mock.calls).toEqual([['token-1'], [undefined], [undefined]]);
  });

  it('reports a widget error, but not an expiry', async () => {
    const turnstile = fakeTurnstile();
    const onError = vi.fn();
    render(<Turnstile siteKey="key-1" onToken={() => undefined} onError={onError} />);
    await loadScript(turnstile);
    const options = turnstile.render.mock.calls[0][1];

    act(() => options['expired-callback']());
    expect(onError).not.toHaveBeenCalled();
    act(() => options['error-callback']());
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('reports an error when the script loads without its API', async () => {
    const onError = vi.fn();
    render(<Turnstile siteKey="key-1" onToken={() => undefined} onError={onError} />);

    await act(async () => {
      scripts()[0].dispatchEvent(new Event('load'));
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(scripts()).toHaveLength(0);
  });

  it('removes the widget on unmount', async () => {
    const turnstile = fakeTurnstile();
    const { unmount } = render(<Turnstile siteKey="key-1" onToken={() => undefined} />);
    await loadScript(turnstile);

    unmount();

    expect(turnstile.remove).toHaveBeenCalledWith('widget-1');
  });

  it('renders without loading the script again once it has loaded', async () => {
    const turnstile = fakeTurnstile();
    window.turnstile = turnstile;
    await act(async () => {
      render(<Turnstile siteKey="key-1" onToken={() => undefined} />);
    });
    expect(scripts()).toHaveLength(0);
    expect(turnstile.render).toHaveBeenCalledTimes(1);
  });

  it('renders nothing if unmounted before the script loads', async () => {
    const turnstile = fakeTurnstile();
    const { unmount } = render(<Turnstile siteKey="key-1" onToken={() => undefined} />);
    unmount();
    await loadScript(turnstile);
    expect(turnstile.render).not.toHaveBeenCalled();
  });

  it('gives no token and reports an error if the script fails to load, and tries again on the next mount', async () => {
    const onToken = vi.fn();
    const onError = vi.fn();
    const { unmount } = render(<Turnstile siteKey="key-1" onToken={onToken} onError={onError} />);
    await act(async () => {
      scripts()[0].dispatchEvent(new Event('error'));
    });
    expect(onToken).toHaveBeenCalledWith(undefined);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(scripts()).toHaveLength(0);

    unmount();
    render(<Turnstile siteKey="key-1" onToken={onToken} />);
    expect(scripts()).toHaveLength(1);
  });
});
