export const GITHUB_OWNER = 'BrianLusina';
export const PORTFOLIO_TOPIC = 'portfolio';

/** Organisations whose `portfolio` repos are listed too, after the token owner's. */
export const GITHUB_ORGANISATIONS = ['SanctumLabs'] as const;

/** `args` adds to the paging arguments. */
const repositories = (args = '') => `repositories(first: 100, after: $cursor${args}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        name url isPrivate isArchived stargazerCount pushedAt
        owner { login }
        defaultBranchRef { target { oid } }
        repositoryTopics(first: 20) { nodes { topic { name } } }
        portfolio: object(expression: "HEAD:.portfolio.md") { ... on Blob { text } }
      }
    }`;

/** The token owner's repos. */
export const LISTING_QUERY = `query Portfolio($cursor: String) {
  viewer {
    ${repositories(', ownerAffiliations: OWNER')}
  }
}`;

/** An organisation's repos the token can read. `ownerAffiliations` is left out: it filters by the viewer's affiliation. */
export const OWNER_LISTING_QUERY = `query OwnerPortfolio($owner: String!, $cursor: String) {
  repositoryOwner(login: $owner) {
    ${repositories()}
  }
}`;

export type ListedRepo = {
  name: string;
  url: string;
  isPrivate: boolean;
  isArchived: boolean;
  stargazerCount: number;
  pushedAt: string | null;
  owner: { login: string };
  defaultBranchRef: { target: { oid: string } | null } | null;
  repositoryTopics: { nodes: Array<{ topic: { name: string } }> };
  /** `text` is null for a file GitHub treats as binary, and absent when the path is a directory. */
  portfolio: { text?: string | null } | null;
};

type Repositories = { repositories: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: ListedRepo[] } };

export type ListingPage = { viewer: Repositories };
/** `repositoryOwner` is null when no user or organisation has that login. */
export type OwnerListingPage = { repositoryOwner: Repositories | null };

/**
 * One query for the blob ids of `paths` in each repo at its commit. Owners, names and expressions go
 * in variables only: repo `i` is alias `r<i>` (`$w<i>`, `$n<i>`), and its path `j` is `o<j>` (`$e<i>_<j>`).
 */
export function blobIdQuery(repos: Array<{ owner: string; name: string; commit: string; paths: string[] }>): {
  query: string;
  variables: Record<string, string>;
} {
  const variables: Record<string, string> = {};
  const params: string[] = [];
  const fields = repos.map((repo, i) => {
    variables[`w${i}`] = repo.owner;
    variables[`n${i}`] = repo.name;
    params.push(`$w${i}: String!`, `$n${i}: String!`);
    const objects = repo.paths.map((path, j) => {
      variables[`e${i}_${j}`] = `${repo.commit}:${path}`;
      params.push(`$e${i}_${j}: String!`);
      return `o${j}: object(expression: $e${i}_${j}) { ... on Blob { oid } }`;
    });
    return `r${i}: repository(owner: $w${i}, name: $n${i}) { ${objects.join(' ')} }`;
  });
  return { query: `query BlobIds(${params.join(', ')}) { ${fields.join(' ')} }`, variables };
}
