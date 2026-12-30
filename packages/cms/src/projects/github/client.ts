export const GITHUB_TIMEOUT_MS = 10_000;
const API = 'https://api.github.com';

export type GithubClient = {
  graphql<T>(query: string, variables: Record<string, unknown>): Promise<T>;
  blob(owner: string, repo: string, oid: string): Promise<Uint8Array>;
};

/** The GitHub API with `token`. Every request goes to api.github.com, and only there. */
export function createGithubClient(token: string, doFetch: typeof fetch = fetch): GithubClient {
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' };
  return {
    async graphql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
      const response = await doFetch(`${API}/graphql`, {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`GitHub GraphQL request failed: ${response.status}`);
      const { data, errors } = (await response.json()) as { data?: T; errors?: Array<{ message: string }> };
      // Partial data comes with errors: a field GitHub failed to resolve reads as null, never as missing.
      if (!data || errors?.length) throw new Error(`GitHub GraphQL error: ${errors?.[0]?.message ?? 'no data'}`);
      return data;
    },
    async blob(owner: string, repo: string, oid: string): Promise<Uint8Array> {
      const response = await doFetch(`${API}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${oid}`, {
        headers,
        signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`GitHub blob request failed: ${response.status}`);
      const { content } = (await response.json()) as { content: string };
      return new Uint8Array(Buffer.from(content, 'base64'));
    },
  };
}
