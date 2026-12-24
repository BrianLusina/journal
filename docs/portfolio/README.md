# Portfolio write-ups

A repository owned by BrianLusina, or by an organisation in `GITHUB_ORGANISATIONS` (`packages/cms/src/projects/github/query.ts`, today SanctumLabs), shows on folio.brianlusina.com when it has the `portfolio` topic and a valid `.portfolio.md` at its root. The file's frontmatter is checked against [`portfolio.schema.json`](../../packages/cms/src/projects/portfolio.schema.json); its body is the project's page.

## Opting a repo in

1. Add the `portfolio` topic to the repository.
2. Copy [`template.portfolio.md`](./template.portfolio.md) to `.portfolio.md` at the repository root and fill it in.
3. Add the caller workflow below as `.github/workflows/portfolio.yml`.
4. Add the repository secret `PORTFOLIO_REVALIDATE_SECRET`. Its value is the production `REVALIDATE_SECRET` of the sites Vercel project. A user account has no organisation secrets, so set it in each repository; in an organisation, one organisation secret shared with the opted-in repositories does instead.

The workflow checks the file on every pull request that touches it, and weekly, so a write-up past its review date fails even when nothing changes. On a push to the default branch it also tells the sites to refresh, so the change shows without waiting for the cache.

```yaml
name: Portfolio
on:
  push:
    branches: [main] # this repo's default branch
    paths: ['.portfolio.md']
  pull_request:
    paths: ['.portfolio.md']
  schedule:
    - cron: '17 6 * * 1' # weekly, so a stale write-up fails even when nothing changes
  workflow_dispatch:
permissions:
  contents: read
jobs:
  portfolio:
    uses: BrianLusina/journal/.github/workflows/portfolio.yml@develop
    secrets:
      PORTFOLIO_REVALIDATE_SECRET: ${{ secrets.PORTFOLIO_REVALIDATE_SECRET }}
```

To check a file locally, from a checkout of this repository:

```bash
bun packages/cms/scripts/check-portfolio.ts path/to/.portfolio.md
```

## Writing the page

The page is read by people who may never open the repository, and some can't, because it's private. Many don't use Git. Write for them: someone curious about how the system is built.

- **Describe the system as it is now,** in enough detail that a reader doesn't need the code: the architecture, how the parts interact, the design decisions and their trade-offs, and why each component exists. Use diagrams, and short code snippets where they explain something better than prose.
- **Name its current limits in plain language,** in one sentence each. For example: what isn't built yet, what depends on configuration, or what it deliberately doesn't do. When a limit goes away, update the page.
- **Leave out the engineering history and housekeeping.** No bugs that were fixed, issues or pull requests, CI status, test counts, release versions, or dependency upkeep. Those belong in the repository's README, its issues and its pull requests. When a fix changes the architecture, describe the new architecture, not the change.
- **Credit where the design came from.** If the project follows a tutorial, a book or another project, say so, and say what was added.
- **Keep it readable.** Aim for documentation, not a log: short sections, plain words, and terms explained the first time they appear.

## Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `title` | yes | The project's name, as shown on its card and page. |
| `tagline` | yes | One line under the title. |
| `summary` | yes | A short paragraph for the project's card and its page description. |
| `kind` | yes | What sort of project it is: `oss`, `work`, `library`, `tool`, `mobile` or `web`. Folio filters on it. |
| `status` | yes | Where the project stands: `live`, `maintained`, `archived` or `wip`. |
| `stack` | yes | Languages, frameworks and services it uses (at least one, no repeats). Folio filters on them. |
| `year` | yes | The year the project started. |
| `lastReviewed` | yes | When the write-up was last checked to be true, as `YYYY-MM-DD`. CI fails once it is more than 6 months old. |
| `featured` | no | Show it among the featured projects on brianlusina.com. |
| `order` | no | Places it before projects without an order, lowest first, instead of newest first. |
| `links.live` | no | Where it runs (`https`). |
| `links.docs` | no | Its documentation (`https`). |
| `cover` | no | An image in this repo, as a path from the repo root, shown on the card and page. |
| `draft` | no | Keep it off the sites; it shows only in draft preview. |

No other fields are allowed. The template's first line points editors that use the YAML language server at the schema, so they complete and check the fields as you type.

## Private repositories

A private repository's project shows no repository link and no star count. Its images can't be served from GitHub, so they are copied to Cloudinary.

## Organisation repositories

An organisation's repositories are a separate source, read with their own token, so they show only once `GITHUB_PORTFOLIO_TOKEN_<ORGANISATION>` (for SanctumLabs, `GITHUB_PORTFOLIO_TOKEN_SANCTUMLABS`) is set on the sites Vercel project. Make it a fine-grained token whose resource owner is the organisation, read-only on Metadata and Contents, for the repositories you opt in; the organisation may need to approve it.

- A project's page is at `/projects/<repo name>`, as for BrianLusina's repos. When two owners have a repository with the same name, the earlier source's project is shown (BrianLusina's, then the organisations' in `GITHUB_ORGANISATIONS` order) and the other is left out and logged; the pull-request check can't see the clash.
- When the organisation's source fails or times out, BrianLusina's projects still show, but the pages aren't cached at the edge until it recovers.
- To add an organisation, add it to `GITHUB_ORGANISATIONS` and set its token.
