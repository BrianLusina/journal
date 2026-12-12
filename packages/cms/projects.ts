// Server-only: project sources, rendering and the .portfolio.md contract. The blog never imports this entry.
export { checkPortfolio } from './src/projects/check';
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
