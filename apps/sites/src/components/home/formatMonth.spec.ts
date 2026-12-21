import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatMonth } from './formatMonth';

describe('formatMonth', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('formats in UTC', () => {
    expect(formatMonth('2024-03-01')).toBe('Mar 2024');
    expect(formatMonth('2024-01-01')).toBe('Jan 2024');
  });

  it("formats in UTC, whatever the server's time zone", () => {
    vi.stubEnv('TZ', 'America/Los_Angeles');

    expect(formatMonth('2024-03-01')).toBe('Mar 2024');
  });
});
