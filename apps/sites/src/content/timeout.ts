/** The most a content read may take; the reads are on every page's critical path. */
export const CONTENT_TIMEOUT_MS = 2000;

/** Rejects with a timeout error if `promise` hasn't settled within `ms`; clears its timer either way. */
export function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
