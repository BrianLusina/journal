import type { ProjectSnapshot } from '@brianlusina/cms/projects';

// Written before every build and dev server by `bun run snapshot` (package.json). Read through a glob
// so tests and type checks run without it. The file is gitignored: it holds private repos' content.
const files = import.meta.glob<ProjectSnapshot>('./generated/github-projects.json', { eager: true, import: 'default' });

/** GitHub's projects as of the build; null when GitHub isn't configured or nothing was snapshotted. */
export const githubSnapshot: ProjectSnapshot = Object.values(files)[0] ?? null;
