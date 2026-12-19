export const GITHUB_OWNER = 'BrianLusina';
export const PORTFOLIO_TOPIC = 'portfolio';

export const LISTING_QUERY = `query Portfolio($cursor: String) {
  viewer {
    repositories(first: 100, after: $cursor, ownerAffiliations: OWNER) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name url isPrivate isArchived stargazerCount pushedAt
        defaultBranchRef { target { oid } }
        repositoryTopics(first: 20) { nodes { topic { name } } }
        portfolio: object(expression: "HEAD:.portfolio.md") { ... on Blob { text } }
      }
    }
  }
}`;

export type ListedRepo = {
  name: string;
  url: string;
  isPrivate: boolean;
  isArchived: boolean;
  stargazerCount: number;
  pushedAt: string | null;
  defaultBranchRef: { target: { oid: string } | null } | null;
  repositoryTopics: { nodes: Array<{ topic: { name: string } }> };
  /** `text` is null for a file GitHub treats as binary, and absent when the path is a directory. */
  portfolio: { text?: string | null } | null;
};

export type ListingPage = {
  viewer: { repositories: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ListedRepo[] } };
};

/**
 * One query for the blob ids of `paths` in each repo at its commit. Names and expressions go in
 * variables only: repo `i` is alias `r<i>` (`$n<i>`), and its path `j` is `o<j>` (`$e<i>_<j>`).
 */
export function blobIdQuery(repos: Array<{ name: string; commit: string; paths: string[] }>): {
  query: string;
  variables: Record<string, string>;
} {
  const variables: Record<string, string> = {};
  const params: string[] = [];
  const fields = repos.map((repo, i) => {
    variables[`n${i}`] = repo.name;
    params.push(`$n${i}: String!`);
    const objects = repo.paths.map((path, j) => {
      variables[`e${i}_${j}`] = `${repo.commit}:${path}`;
      params.push(`$e${i}_${j}: String!`);
      return `o${j}: object(expression: $e${i}_${j}) { ... on Blob { oid } }`;
    });
    return `r${i}: repository(owner: "${GITHUB_OWNER}", name: $n${i}) { ${objects.join(' ')} }`;
  });
  return { query: `query BlobIds(${params.join(', ')}) { ${fields.join(' ')} }`, variables };
}
