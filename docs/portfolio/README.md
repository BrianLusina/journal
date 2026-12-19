# Portfolio write-ups

A repository shows on folio.brianlusina.com when it has the `portfolio` topic and a valid `.portfolio.md` at its root. The file's frontmatter is checked against [`portfolio.schema.json`](../../packages/cms/src/projects/portfolio.schema.json); its body is the project's page. The folio's project list and pages arrive in P11 of the [sites roadmap](../superpowers/plans/2026-11-12-sites-roadmap.md); until then, opting in only gets the file checked.

## Opting a repo in

1. Add the `portfolio` topic to the repository.
2. Copy [`template.portfolio.md`](./template.portfolio.md) to `.portfolio.md` at the repository root and fill it in.
3. Add the caller workflow below as `.github/workflows/portfolio.yml`.
4. Add the repository secret `PORTFOLIO_REVALIDATE_SECRET`. Its value is the production `REVALIDATE_SECRET` of the sites Vercel project. A user account has no organisation secrets, so set it in each repository.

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

## Until the sites deploy the revalidate endpoint

The endpoint the workflow calls ships after this workflow. Until it is deployed, the "Tell the sites" step gets a 404 on default-branch pushes and the run fails; the check itself is unaffected.
