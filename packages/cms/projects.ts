// Server-only: project sources, rendering and the .portfolio.md contract. The blog never imports this entry.
export { featuredProjects } from './src/projects/featured';
export { loadProjects, projectSourcesFromEnv, sortProjects } from './src/projects/aggregate';
export { checkPortfolio } from './src/projects/check';
export {
  createGithubProjectSource,
  githubTokenFromEnv,
  GITHUB_ORGANISATIONS,
  GITHUB_OWNER,
  PORTFOLIO_TOPIC,
} from './src/projects/github/source';
export { snapshotProjectSource, type ProjectSnapshot } from './src/projects/snapshot';
export { sanityProjectSource } from './src/projects/sanity/source';
export { BODY_IMAGE_WIDTH, collectImageSources, renderMarkdown, type Resolver } from './src/projects/render';
export type { ProjectAdapter, ProjectList, ProjectSource, UnifiedProject } from './src/projects/types';
export {
  isStale,
  parsePortfolioFile,
  validatePortfolioFrontmatter,
  STALE_AFTER_MONTHS,
  type PortfolioFile,
  type PortfolioFrontmatter,
  type PortfolioKind,
  type PortfolioStatus,
  type Validation,
} from './src/projects/portfolio';
