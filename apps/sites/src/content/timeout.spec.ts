import { withTimeout } from './timeout';

afterEach(() => vi.useRealTimers());

describe('withTimeout', () => {
  it('rejects after the budget', async () => {
    vi.useFakeTimers();
    const result = withTimeout(new Promise<never>(() => {}), 50, 'Profile read');
    const assertion = expect(result).rejects.toThrow('Profile read timed out after 50 ms');

    await vi.advanceTimersByTimeAsync(50);

    await assertion;
  });

  it('resolves and clears the timer when the promise settles first', async () => {
    vi.useFakeTimers();

    await expect(withTimeout(Promise.resolve('ok'), 50, 'x')).resolves.toBe('ok');

    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects with the original error and clears the timer', async () => {
    vi.useFakeTimers();

    await expect(withTimeout(Promise.reject(new Error('boom')), 50, 'x')).rejects.toThrow('boom');

    expect(vi.getTimerCount()).toBe(0);
  });
});
